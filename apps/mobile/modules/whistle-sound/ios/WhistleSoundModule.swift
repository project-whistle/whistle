import AVFoundation
import ExpoModulesCore
import MediaPlayer

/// Repeats one sound until it is stopped, also while the phone is locked. That needs the background
/// mode "audio".
public class WhistleSoundModule: Module {
  private var player: AVAudioPlayer?
  private var observers: [NSObjectProtocol] = []
  private var remoteStops: [(MPRemoteCommand, Any)] = []

  public func definition() -> ModuleDefinition {
    Name("WhistleSound")
    Events("onStopped")

    // With a title, the lock screen shows it with a stop button, and a phone call ends the sound.
    // Without one only the app can stop it. Rejects when nothing can be heard.
    AsyncFunction("play") { (name: String, title: String?) -> [String: Any] in
      guard
        let url = Bundle(for: WhistleSoundModule.self).url(forResource: "WhistleSound", withExtension: "bundle"),
        let file = Bundle(url: url)?.url(forResource: name, withExtension: "wav")
      else { throw WhistleSoundException() }
      let next = try AVAudioPlayer(contentsOf: file)
      next.volume = 1
      next.numberOfLoops = -1
      self.silence()
      self.player = next
      let session = AVAudioSession.sharedInstance()
      do {
        // "playback" is heard even when the ring switch is on silent. The lock screen only offers a
        // stop button without mixing. With mixing, no other app can push the sound aside.
        try session.setCategory(.playback, options: title == nil ? [.duckOthers] : [])
        try session.setActive(true)
        guard next.play() else { throw WhistleSoundException() }
      } catch {
        self.silence()
        throw error
      }
      if let title { self.offerStop(title) } else { self.insist() }
      return ["volume": session.outputVolume, "headphones": self.headphones(session)]
    }.runOnQueue(.main)

    AsyncFunction("stop") {
      self.silence()
    }.runOnQueue(.main)

    OnDestroy {
      DispatchQueue.main.async { self.silence() }
    }
  }

  private func headphones(_ session: AVAudioSession) -> Bool {
    let inEar: Set<AVAudioSession.Port> = [.headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE]
    return session.currentRoute.outputs.contains { inEar.contains($0.portType) }
  }

  private func offerStop(_ title: String) {
    let center = MPRemoteCommandCenter.shared()
    for command in [center.pauseCommand, center.stopCommand, center.togglePlayPauseCommand] {
      command.isEnabled = true
      let target = command.addTarget { [weak self] _ in
        self?.stoppedOutside()
        return .success
      }
      remoteStops.append((command, target))
    }
    // Does nothing: turning it on again is for the app. A lone pause may be shown as disabled.
    center.playCommand.isEnabled = true
    remoteStops.append((center.playCommand, center.playCommand.addTarget { _ in .commandFailed }))
    observe(AVAudioSession.interruptionNotification) { [weak self] note in
      if Self.interruption(note) == .began { self?.stoppedOutside() }
    }
    observe(AVAudioSession.mediaServicesWereResetNotification) { [weak self] _ in self?.stoppedOutside() }
    MPNowPlayingInfoCenter.default().nowPlayingInfo = [
      MPMediaItemPropertyTitle: title,
      MPNowPlayingInfoPropertyPlaybackRate: 1.0,
    ]
    MPNowPlayingInfoCenter.default().playbackState = .playing
  }

  /// iOS silences it during a phone call, maybe with 911. Afterwards it goes on.
  private func insist() {
    observe(AVAudioSession.interruptionNotification) { [weak self] note in
      if Self.interruption(note) == .ended { self?.goOn() }
    }
    // Not every interruption says that it has ended.
    observe(UIApplication.didBecomeActiveNotification) { [weak self] _ in self?.goOn() }
    observe(AVAudioSession.mediaServicesWereResetNotification) { [weak self] _ in self?.stoppedOutside() }
  }

  private func goOn() {
    guard let player, !player.isPlaying else { return }
    try? AVAudioSession.sharedInstance().setActive(true)
    player.play()
  }

  private func observe(_ name: Notification.Name, _ action: @escaping (Notification) -> Void) {
    observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main, using: action))
  }

  private static func interruption(_ note: Notification) -> AVAudioSession.InterruptionType? {
    (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt).flatMap(AVAudioSession.InterruptionType.init)
  }

  /// The button in the app has to learn about it.
  private func stoppedOutside() {
    guard player != nil else { return }
    silence()
    sendEvent("onStopped")
  }

  private func silence() {
    guard let player else { return }
    player.stop()
    self.player = nil
    remoteStops.forEach { $0.0.removeTarget($0.1) }
    remoteStops = []
    observers.forEach(NotificationCenter.default.removeObserver)
    observers = []
    MPNowPlayingInfoCenter.default().playbackState = .stopped
    MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
}

internal final class WhistleSoundException: Exception, @unchecked Sendable {
  override var reason: String { "The whistle cannot be played" }
}

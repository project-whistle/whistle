import AVFoundation
import ExpoModulesCore

public class WhistleSoundModule: Module {
  private var player: AVAudioPlayer?

  public func definition() -> ModuleDefinition {
    Name("WhistleSound")

    // Resolves to the volume of the phone, from 0 to 1. Rejects when nothing can be heard.
    AsyncFunction("play") { (name: String, rounds: Int) -> Float in
      guard
        let url = Bundle(for: WhistleSoundModule.self).url(forResource: "WhistleSound", withExtension: "bundle"),
        let file = Bundle(url: url)?.url(forResource: name, withExtension: "wav")
      else { throw WhistleSoundException() }
      let session = AVAudioSession.sharedInstance()
      // "playback" is heard even when the ring switch is on silent.
      try session.setCategory(.playback, options: [.duckOthers])
      try session.setActive(true)
      let next = try AVAudioPlayer(contentsOf: file)
      next.volume = 1
      // 0 means until it is stopped.
      next.numberOfLoops = rounds - 1
      self.player?.stop()
      self.player = next
      guard next.play() else { throw WhistleSoundException() }
      return session.outputVolume
    }.runOnQueue(.main)

    AsyncFunction("stop") {
      self.silence()
    }.runOnQueue(.main)

    OnDestroy {
      self.silence()
    }
  }

  private func silence() {
    guard let player else { return }
    player.stop()
    self.player = nil
    try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
  }
}

internal final class WhistleSoundException: Exception, @unchecked Sendable {
  override var reason: String { "The whistle cannot be played" }
}

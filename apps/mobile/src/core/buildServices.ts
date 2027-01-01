import type {
  Contact,
  KeyValueStore,
  LocationAdapter,
  NavigationAdapter,
  RecordingsAdapter,
  ShareAdapter,
  SirenAdapter,
  WhistleAdapter,
} from '../adapters/types';
import type { Transport } from '../api/transport';
import { createWhistleApi } from '../api/WhistleApi';
import { AlertsController } from './AlertsController';
import type { Clock } from './clock';
import { FriendsController } from './FriendsController';
import { HelpController } from './HelpController';
import { LocationSequence } from './LocationSequence';
import { PinCheck } from './PinCheck';
import { PresenceKeeper } from './PresenceKeeper';
import { SettingsKeeper } from './SettingsKeeper';
import { WhistleController } from './WhistleController';

type Parts = {
  transport: Transport;
  clock: Clock;
  store: KeyValueStore;
  phone: LocationAdapter & NavigationAdapter;
  siren: SirenAdapter;
  whistle: WhistleAdapter;
  contacts: Contact[];
  share: ShareAdapter;
  recordings: RecordingsAdapter;
  digest: (text: string) => Promise<string>;
  newId: () => string;
};

/** Everything that lives from one app start to the next. */
export function buildServices({ transport, clock, store, phone, siren, whistle: sound, contacts, share, recordings, digest, newId }: Parts) {
  const api = createWhistleApi(transport);
  const settings = new SettingsKeeper({ api, clock, store, newId });
  const pin = new PinCheck({ clock, store, digest, newId });
  const sequence = new LocationSequence({ clock, store });
  const help = new HelpController({ api, settings, clock, location: phone, siren, pin, sequence, newId });
  const alerts = new AlertsController({ api, clock, location: phone, navigation: phone, newId });
  const presence = new PresenceKeeper({ api, settings, clock, location: phone, store, newId });
  const friends = new FriendsController({ api, clock, newId });
  const whistle = new WhistleController(sound, pin, help.confirmPin);
  const running = [help, alerts, presence];
  let foreground = true;
  // Whoever whistles on the way there has the phone locked in a pocket. The app keeps running for the
  // sound, and has to notice when the call is over.
  const followAlert = () => alerts.setForeground(foreground || whistle.getState().sounding?.place === 'alert');
  return {
    api,
    settings,
    recordings,
    help,
    alerts,
    friends,
    whistle,
    contacts,
    share,
    start() {
      const follow = () => {
        const state = help.getState();
        void recordings.follow(state.phase === 'active' ? state.event : null);
      };
      help.subscribe(follow);
      follow();
      help.subscribe(() => {
        const { phase } = help.getState();
        if (phase === 'idle' || phase === 'countdown') whistle.leave('help');
        // The person's own call may have to stay silent.
        if (phase !== 'idle') (['alert', 'try'] as const).forEach((place) => whistle.leave(place));
      });
      alerts.subscribe(() => {
        const { open } = alerts.getState();
        if (!open || open.over) whistle.leave('alert');
      });
      whistle.subscribe(followAlert);
      running.forEach((service) => service.start());
    },
    setForeground(now: boolean) {
      foreground = now;
      help.setForeground(now);
      presence.setForeground(now);
      followAlert();
    },
    dispose: () => [whistle, ...running].forEach((service) => service.dispose()),
  };
}

export type Services = ReturnType<typeof buildServices>;

/** What this phone itself remembers. */
export async function forgetPhone(store: KeyValueStore, recordings: RecordingsAdapter): Promise<void> {
  const parts = [SettingsKeeper, PresenceKeeper, PinCheck, LocationSequence];
  await Promise.all([recordings.reset(), ...parts.map((part) => part.forget(store))]);
}

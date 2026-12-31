import type {
  KeyValueStore,
  LocationAdapter,
  NavigationAdapter,
  RecordingsAdapter,
  SirenAdapter,
} from '../adapters/types';
import type { Transport } from '../api/transport';
import { createWhistleApi } from '../api/WhistleApi';
import { AlertsController } from './AlertsController';
import type { Clock } from './clock';
import { FriendsController } from './FriendsController';
import { HelpController } from './HelpController';
import { PresenceKeeper } from './PresenceKeeper';
import { SettingsKeeper } from './SettingsKeeper';

type Parts = {
  transport: Transport;
  clock: Clock;
  store: KeyValueStore;
  phone: LocationAdapter & NavigationAdapter;
  siren: SirenAdapter;
  recordings: RecordingsAdapter;
  newId: () => string;
};

/** Everything that lives from one app start to the next. */
export function buildServices({ transport, clock, store, phone, siren, recordings, newId }: Parts) {
  const api = createWhistleApi(transport);
  const settings = new SettingsKeeper({ api, clock, store, newId });
  const help = new HelpController({ api, settings, clock, location: phone, siren, newId });
  const alerts = new AlertsController({ api, clock, location: phone, navigation: phone, newId });
  const presence = new PresenceKeeper({ api, settings, clock, location: phone, store, newId });
  const friends = new FriendsController({ api, clock, newId });
  const running = [help, alerts, presence];
  return {
    api,
    settings,
    recordings,
    help,
    alerts,
    friends,
    start() {
      const follow = () => {
        const state = help.getState();
        void recordings.follow(state.phase === 'active' ? state.event : null);
      };
      help.subscribe(follow);
      follow();
      running.forEach((service) => service.start());
    },
    setForeground: (foreground: boolean) => running.forEach((service) => service.setForeground(foreground)),
    dispose: () => running.forEach((service) => service.dispose()),
  };
}

export type Services = ReturnType<typeof buildServices>;

/** What this phone itself remembers. */
export async function forgetPhone(store: KeyValueStore, recordings: RecordingsAdapter): Promise<void> {
  await Promise.all([recordings.reset(), SettingsKeeper.forget(store), PresenceKeeper.forget(store)]);
}

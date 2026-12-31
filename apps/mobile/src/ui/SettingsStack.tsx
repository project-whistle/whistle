import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useApp } from './AppContext';
import { LanguageScreen } from './LanguagePicker';
import { EnterCodeScreen, FriendScreen, FriendsScreen, InviteScreen } from './screens/Friends';
import { NoteScreen } from './screens/NoteScreen';
import { NotifyScreen } from './screens/NotifyScreen';
import { PrivacyScreen } from './screens/PrivacyScreen';
import { RecordingScreen, RecordingsScreen } from './screens/Recordings';
import { ChangePinScreen, SettingsScreen } from './screens/Settings';

type Pages = {
  settings: undefined;
  language: undefined;
  notify: undefined;
  friends: undefined;
  friend: { id: string };
  invite: undefined;
  code: undefined;
  note: undefined;
  pin: undefined;
  recordings: undefined;
  recording: { id: string };
  privacy: undefined;
};
const Stack = createNativeStackNavigator<Pages>();

export function SettingsStack() {
  const { services, prefs, onPrefs } = useApp();
  return (
    // Pages are see-through, so sliding one over another would show both.
    <Stack.Navigator screenOptions={{ headerShown: false, animation: 'none' }}>
      <Stack.Screen name="settings">
        {({ navigation }) => <SettingsScreen onOpen={(page) => navigation.navigate(page)} />}
      </Stack.Screen>
      <Stack.Screen name="language">
        {({ navigation }) => (
          <LanguageScreen
            locale={prefs.locale}
            onChange={(locale) => onPrefs({ locale })}
            onClose={navigation.goBack}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="notify">{({ navigation }) => <NotifyScreen onClose={navigation.goBack} />}</Stack.Screen>
      <Stack.Screen name="friends">
        {({ navigation }) => (
          <FriendsScreen
            onFriend={(id) => navigation.navigate('friend', { id })}
            onInvite={() => navigation.navigate('invite')}
            onCode={() => navigation.navigate('code')}
            onNotify={() => navigation.navigate('notify')}
            onClose={navigation.goBack}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="friend">
        {({ navigation, route }) => <FriendScreen id={route.params.id} onClose={navigation.goBack} />}
      </Stack.Screen>
      <Stack.Screen name="invite">{({ navigation }) => <InviteScreen onClose={navigation.goBack} />}</Stack.Screen>
      <Stack.Screen name="code">{({ navigation }) => <EnterCodeScreen onClose={navigation.goBack} />}</Stack.Screen>
      <Stack.Screen name="note">
        {({ navigation }) => (
          <NoteScreen
            note={prefs.note}
            onSave={(note) => {
              onPrefs({ note });
              navigation.goBack();
            }}
            onClose={navigation.goBack}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="pin">
        {({ navigation }) => (
          <ChangePinScreen
            onSave={(pin, current) => services.help.savePin(pin, current)}
            onClose={navigation.goBack}
          />
        )}
      </Stack.Screen>
      <Stack.Screen name="recordings">
        {({ navigation }) => (
          <RecordingsScreen onOpen={(id) => navigation.navigate('recording', { id })} onClose={navigation.goBack} />
        )}
      </Stack.Screen>
      <Stack.Screen name="recording">
        {({ navigation, route }) => <RecordingScreen id={route.params.id} onClose={navigation.goBack} />}
      </Stack.Screen>
      <Stack.Screen name="privacy">{({ navigation }) => <PrivacyScreen onClose={navigation.goBack} />}</Stack.Screen>
    </Stack.Navigator>
  );
}

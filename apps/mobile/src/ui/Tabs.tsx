import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { HelpController } from '../core/HelpController';
import { useStrings, type Locale } from '../i18n';
import { Page, Txt } from './parts';
import { ChangePinScreen, SettingsScreen } from './screens/Settings';
import { WhistleScreen } from './screens/WhistleScreen';
import { color } from './theme';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<{ settings: undefined; changePin: undefined }>();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: color.asphalt,
    card: color.asphalt,
    border: color.line,
    primary: color.silver,
    text: color.silver,
  },
};

type Props = { controller: HelpController; locale: Locale; onLocale: (locale: Locale) => void };

export function Tabs({ controller, locale, onLocale }: Props) {
  const t = useStrings();
  return (
    <NavigationContainer theme={theme}>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarIconStyle: { display: 'none' },
          tabBarLabelPosition: 'beside-icon',
          tabBarLabelStyle: { fontSize: 17, fontWeight: '700' },
          tabBarActiveTintColor: color.silver,
          tabBarInactiveTintColor: color.dim,
        }}
      >
        <Tab.Screen name="whistle" options={{ title: t.tabs.whistle, tabBarButtonTestID: 'tab-whistle' }}>
          {() => <WhistleScreen onPress={(level) => controller.press(level)} />}
        </Tab.Screen>
        <Tab.Screen name="community" options={{ title: t.tabs.community, tabBarButtonTestID: 'tab-community' }}>
          {() => (
            <Page>
              <Txt kind="title">{t.community.title}</Txt>
              <Txt>{t.community.body}</Txt>
            </Page>
          )}
        </Tab.Screen>
        <Tab.Screen name="settingsTab" options={{ title: t.tabs.settings, tabBarButtonTestID: 'tab-settings' }}>
          {() => (
            <Stack.Navigator screenOptions={{ headerShown: false }}>
              <Stack.Screen name="settings">
                {({ navigation }) => (
                  <SettingsScreen
                    locale={locale}
                    onLocale={onLocale}
                    onChangePin={() => navigation.navigate('changePin')}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="changePin">
                {({ navigation }) => (
                  <ChangePinScreen
                    onCurrent={(pin) => controller.confirmCurrentPin(pin)}
                    onSave={(change) => controller.savePins(change)}
                    onClose={() => navigation.goBack()}
                  />
                )}
              </Stack.Screen>
            </Stack.Navigator>
          )}
        </Tab.Screen>
      </Tab.Navigator>
    </NavigationContainer>
  );
}

import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { ColorValue } from 'react-native';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { HelpController } from '../core/HelpController';
import { useStrings, type Locale } from '../i18n';
import { Icon, type IconName } from './Icon';
import { LanguageScreen } from './LanguagePicker';
import { Badge, Page, Txt } from './parts';
import { ChangePinScreen, SettingsScreen } from './screens/Settings';
import { MIN_BOTTOM, WhistleScreen } from './screens/WhistleScreen';
import { color } from './theme';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator<{ settings: undefined; language: undefined; changePin: undefined }>();

const theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    // The night sky is drawn once, behind everything.
    background: 'transparent',
    card: 'transparent',
    border: color.line,
    primary: color.text,
    text: color.text,
  },
};

const tabIcon = (name: IconName) => ({ color: tint }: { color: ColorValue }) => <Icon name={name} size={26} tint={String(tint)} />;

type Props = { controller: HelpController; locale: Locale; onLocale: (locale: Locale) => void };

export function Tabs({ controller, locale, onLocale }: Props) {
  const t = useStrings();
  const { bottom } = useSafeAreaInsets();
  return (
    <NavigationContainer theme={theme}>
      <Tab.Navigator
        safeAreaInsets={{ bottom: Math.max(bottom, MIN_BOTTOM) }}
        screenOptions={{
          headerShown: false,
          tabBarStyle: { borderTopWidth: 0, elevation: 0 },
          tabBarLabelStyle: { fontSize: 12, fontWeight: '500' },
          tabBarActiveTintColor: color.text,
          tabBarInactiveTintColor: color.dim,
        }}
      >
        <Tab.Screen name="whistle" options={{ title: t.tabs.whistle, tabBarIcon: tabIcon('whistle'), tabBarButtonTestID: 'tab-whistle' }}>
          {() => <WhistleScreen onPress={(level) => controller.press(level)} />}
        </Tab.Screen>
        <Tab.Screen name="community" options={{ title: t.tabs.community, tabBarIcon: tabIcon('people'), tabBarButtonTestID: 'tab-community' }}>
          {() => (
            <Page centered>
              <Badge icon="people" size={96} />
              <Txt kind="title">{t.community.title}</Txt>
              <Txt center>{t.community.body}</Txt>
            </Page>
          )}
        </Tab.Screen>
        <Tab.Screen name="settingsTab" options={{ title: t.tabs.settings, tabBarIcon: tabIcon('settings'), tabBarButtonTestID: 'tab-settings' }}>
          {() => (
            <Stack.Navigator screenOptions={{ headerShown: false, animation: 'none' }}>
              <Stack.Screen name="settings">
                {({ navigation }) => (
                  <SettingsScreen
                    onLanguage={() => navigation.navigate('language')}
                    onChangePin={() => navigation.navigate('changePin')}
                  />
                )}
              </Stack.Screen>
              <Stack.Screen name="language">
                {({ navigation }) => (
                  <LanguageScreen locale={locale} onChange={onLocale} onClose={() => navigation.goBack()} />
                )}
              </Stack.Screen>
              <Stack.Screen name="changePin">
                {({ navigation }) => (
                  <ChangePinScreen
                    onSave={(pin, current) => controller.savePin(pin, current)}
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

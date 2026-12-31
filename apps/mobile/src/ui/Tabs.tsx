import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStrings } from '../i18n';
import { AlertNotice } from './AlertNotice';
import { useApp } from './AppContext';
import { Icon, type IconName } from './Icon';
import { CommunityScreen } from './screens/Community';
import { WhistleScreen } from './screens/WhistleScreen';
import { SettingsStack } from './SettingsStack';
import { color } from './theme';

const Tab = createBottomTabNavigator();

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

const tabIcon = (name: IconName) => ({ color: tint }: { color: ColorValue }) => (
  <Icon name={name} size={26} tint={String(tint)} />
);

export function Tabs() {
  const t = useStrings();
  const { help } = useApp().services;
  const { bottom } = useSafeAreaInsets();
  return (
    <>
      <AlertNotice />
      <NavigationContainer theme={theme}>
        <Tab.Navigator
          safeAreaInsets={{ bottom: Math.max(bottom, 8) }}
          screenOptions={{
            headerShown: false,
            tabBarStyle: { borderTopWidth: 0, elevation: 0 },
            tabBarLabelStyle: { fontSize: 12, fontWeight: '500' },
            tabBarActiveTintColor: color.text,
            tabBarInactiveTintColor: color.dim,
            tabBarHideOnKeyboard: true,
          }}
        >
          <Tab.Screen
            name="whistle"
            options={{ title: t.tabs.whistle, tabBarIcon: tabIcon('whistle'), tabBarButtonTestID: 'tab-whistle' }}
          >
            {() => <WhistleScreen onPress={(level) => help.press(level)} />}
          </Tab.Screen>
          <Tab.Screen
            name="community"
            component={CommunityScreen}
            options={{ title: t.tabs.community, tabBarIcon: tabIcon('people'), tabBarButtonTestID: 'tab-community' }}
          />
          <Tab.Screen
            name="settingsTab"
            component={SettingsStack}
            options={{ title: t.tabs.settings, tabBarIcon: tabIcon('settings'), tabBarButtonTestID: 'tab-settings' }}
          />
        </Tab.Navigator>
      </NavigationContainer>
    </>
  );
}

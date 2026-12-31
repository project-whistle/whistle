import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNavigationContainerRef, DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useCallback, useEffect } from 'react';
import { Pressable, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStrings } from '../i18n';
import { AlertNotice } from './AlertNotice';
import { useApp } from './AppContext';
import { Icon, type IconName } from './Icon';
import { ContactsScreen, PhoneScreen } from './screens/AddByPhone';
import { AddFriendScreen, EnterCodeScreen, MyCodeScreen } from './screens/AddFriend';
import { CommunityScreen } from './screens/Community';
import { WhistleScreen } from './screens/WhistleScreen';
import { SettingsStack } from './SettingsStack';
import { color } from './theme';

export type RootPages = {
  tabs: undefined;
  add: undefined;
  myCode: undefined;
  code: { scanned?: string } | undefined;
  phone: undefined;
  contacts: undefined;
};
const Stack = createNativeStackNavigator<RootPages>();
const Tab = createBottomTabNavigator();
const root = createNavigationContainerRef<RootPages>();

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

/** On every tab, so that adding someone is always one tap away. */
export function AddFriendButton() {
  const t = useStrings();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t.addFriend.title}
      onPress={() => root.isReady() && root.navigate('add')}
      testID="add-friend-anywhere"
      hitSlop={8}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: color.key,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name="addPerson" size={24} tint={color.text} />
    </Pressable>
  );
}

/** `scanned` is a code from an invite link that still has to be shown. */
export function Tabs({ scanned = null, onShown }: { scanned?: string | null; onShown?: () => void }) {
  const showScanned = useCallback(() => {
    if (scanned === null || !root.isReady()) return;
    root.navigate('code', { scanned });
    onShown?.();
  }, [scanned, onShown]);
  useEffect(showScanned, [showScanned]);
  return (
    <>
      <AlertNotice />
      <NavigationContainer ref={root} theme={theme} onReady={showScanned}>
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'none' }}>
          <Stack.Screen name="tabs" component={MainTabs} />
          <Stack.Screen name="add">
            {({ navigation }) => (
              <AddFriendScreen onOpen={(way) => navigation.navigate(way)} onClose={navigation.goBack} />
            )}
          </Stack.Screen>
          <Stack.Screen name="myCode">
            {({ navigation }) => <MyCodeScreen onClose={navigation.goBack} />}
          </Stack.Screen>
          <Stack.Screen name="code">
            {({ navigation, route }) => (
              <EnterCodeScreen
                key={route.params?.scanned}
                scanned={route.params?.scanned}
                onMyCode={() => navigation.navigate('myCode')}
                onDone={() => navigation.popTo('add')}
                onClose={navigation.goBack}
              />
            )}
          </Stack.Screen>
          <Stack.Screen name="phone">
            {({ navigation }) => <PhoneScreen onDone={() => navigation.popTo('add')} onClose={navigation.goBack} />}
          </Stack.Screen>
          <Stack.Screen name="contacts">
            {({ navigation }) => (
              <ContactsScreen onDone={() => navigation.popTo('add')} onClose={navigation.goBack} />
            )}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
    </>
  );
}

function MainTabs() {
  const t = useStrings();
  const { help } = useApp().services;
  const { bottom } = useSafeAreaInsets();
  return (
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
  );
}

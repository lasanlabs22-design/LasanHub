import React, { useState, useEffect } from "react";
import { View, StyleSheet } from "react-native";
import {
  NavigationContainer,
  createNavigationContainerRef,
} from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { colors } from "../theme/colors";
import { fonts, size } from "../theme/typography";
import { useAuth } from "../context/AuthContext";
import { Role } from "../data/roles";
import type { RootStackParamList, TabParamList } from "./types";
import OnboardingScreen from "../screens/OnboardingScreen";
import AuthScreen from "../screens/AuthScreen";
import WelcomeScreen from "../screens/WelcomeScreen";
import HomeScreen from "../screens/HomeScreen";
import ProfileScreen from "../screens/ProfileScreen";
import RequestsScreen from "../screens/RequestsScreen";
import SettingsScreen from "../screens/SettingsScreen";
import SignInScreen from "../screens/SignInScreen";
import WorkScreen from "../screens/WorkScreen";
import NotificationsScreen from "../screens/NotificationsScreen";
import FaqScreen from "../screens/FaqScreen";
import OfflineScreen from "../screens/OfflineScreen";
import MyHoardingsScreen from "../screens/MyHoardingsScreen";
import HoardingFormScreen from "../screens/HoardingFormScreen";
import { usePartnerPush } from "../hooks/usePartnerPush";

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

/** Filled when active, outline when not */
const ICONS: Record<keyof TabParamList, { on: string; off: string }> = {
  Home: { on: "view-dashboard", off: "view-dashboard-outline" },
  Support: { on: "message-text", off: "message-text-outline" },
  Work: { on: "briefcase", off: "briefcase-outline" },
  Account: { on: "account-circle", off: "account-circle-outline" },
};

/** Space kept clear at the bottom even when the system reports none */
const MIN_BOTTOM_GAP = 14;

function Tabs() {
  const insets = useSafeAreaInsets();

  // Gesture navigation with the bar hidden (common on OnePlus, Xiaomi
  // and others) reports a zero inset while the swipe-up zone still
  // covers the bottom edge — so never let the labels sit right on it
  const bottomGap = Math.max(insets.bottom, MIN_BOTTOM_GAP);

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textLight,
        /* The bar is a fixed height, so its labels don't scale with the
           system font — they'd clip. Everything above it does scale. */
        tabBarAllowFontScaling: false,
        tabBarStyle: {
          height: 62 + bottomGap,
          paddingBottom: bottomGap,
          paddingTop: 8,
          backgroundColor: colors.white,
          borderTopWidth: 1,
          borderTopColor: colors.border,
        },
        tabBarLabelStyle: {
          fontFamily: fonts.medium,
          fontSize: size.xxs,
        },
        tabBarIcon: ({ color, focused }) => {
          const icon = ICONS[route.name];
          return (
            <MaterialCommunityIcons
              name={(focused ? icon.on : icon.off) as any}
              size={22}
              color={color}
            />
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="Support" component={RequestsScreen} />
      <Tab.Screen name="Work" component={WorkScreen} />
      <Tab.Screen name="Account" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

/** Lets a tapped notification open a screen from outside any screen */
const navigationRef = createNavigationContainerRef<RootStackParamList>();

export default function AppNavigator() {
  const { isReady, isSignedIn, profile, profileState } = useAuth();

  usePartnerPush(navigationRef);

  /**
   * Three steps before the form, none of them persisted — anyone
   * without a profile should see the whole pitch again next launch.
   * Once a profile exists it carries the role, and none of this matters.
   */
  const [seenOnboarding, setSeenOnboarding] = useState(false);
  const [chosenRole, setChosenRole] = useState<Role | null>(null);
  const [seenWelcome, setSeenWelcome] = useState(false);

  /* "Already registered? Sign in" from AuthScreen takes over the stack
     until they finish or back out — same not-persisted treatment as
     the steps above. */
  const [signingIn, setSigningIn] = useState(false);

  /* Signing out sends them back to the start, not a half-filled form */
  useEffect(() => {
    if (!isSignedIn && !profile) {
      setSeenOnboarding(false);
      setChosenRole(null);
      setSeenWelcome(false);
      setSigningIn(false);
    }
  }, [isSignedIn, profile]);

  // Hold the splash until we know which screen belongs on screen
  if (!isReady) {
    return <View style={styles.blank} />;
  }

  /* Signed in, but the server didn't answer — we don't know yet whether
     they have a profile, so don't guess and send them to sign-up */
  const couldNotLoad =
    isSignedIn && !profile && profileState === "failed" && !signingIn;

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {couldNotLoad ? (
          <Stack.Screen name="Offline" component={OfflineScreen} />
        ) : signingIn && !profile ? (
          /* Returning user, verifying their existing number —
             takes over ahead of the onboarding/role/welcome steps */
          <Stack.Screen name="SignIn">
            {() => (
              <SignInScreen
                onDone={() => setSigningIn(false)}
                onCancel={() => setSigningIn(false)}
              />
            )}
          </Stack.Screen>
        ) : !profile && !seenOnboarding ? (
          /* What Lasan Hub is, and who each part is for */
          <Stack.Screen name="Onboarding">
            {() => <OnboardingScreen onDone={() => setSeenOnboarding(true)} />}
          </Stack.Screen>
        ) : !profile && !chosenRole ? (
          /* Pick what you are */
          <Stack.Screen name="Auth">
            {() => (
              <AuthScreen
                onContinue={(r) => setChosenRole(r)}
                onExisting={() => setSigningIn(true)}
              />
            )}
          </Stack.Screen>
        ) : !profile && !seenWelcome ? (
          /* The pitch for that role specifically */
          <Stack.Screen name="Welcome">
            {() => (
              <WelcomeScreen
                role={chosenRole!}
                onContinue={() => setSeenWelcome(true)}
                onBack={() => setChosenRole(null)}
              />
            )}
          </Stack.Screen>
        ) : !profile ? (
          /* The form, shaped by their role. The number gets verified
             when they submit. */
          <Stack.Screen name="CreateProfile">
            {() => (
              <ProfileScreen
                role={chosenRole || "influencer"}
                onBack={() => setSeenWelcome(false)}
              />
            )}
          </Stack.Screen>
        ) : (
          <>
            <Stack.Screen name="Main" component={Tabs} />
            <Stack.Screen
              name="Profile"
              component={ProfileScreen}
              options={{ presentation: "modal" }}
            />
            <Stack.Screen
              name="Notifications"
              component={NotificationsScreen}
            />
            <Stack.Screen name="Faq" component={FaqScreen} />
            <Stack.Screen name="Hoardings" component={MyHoardingsScreen} />
            <Stack.Screen name="HoardingForm" component={HoardingFormScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  blank: { flex: 1, backgroundColor: colors.ink },
});

import React, { useEffect, useState } from 'react';
import { Stack, useRouter, useSegments, useRootNavigationState } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useAuthStore } from '../src/store/authStore';
import { LoadingScreen } from '../src/components/LoadingScreen';
import * as Linking from 'expo-linking';

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const navigationState = useRootNavigationState();
  const { isAuthenticated, isLoading, checkAuth, exchangeSession } = useAuthStore();
  const [isInitialized, setIsInitialized] = useState(false);

  useEffect(() => {
    const initAuth = async () => {
      // Check for OAuth callback session_id
      const url = await Linking.getInitialURL();
      if (url) {
        const parsed = Linking.parse(url);
        const sessionId = parsed.queryParams?.session_id as string;
        if (sessionId) {
          try {
            await exchangeSession(sessionId);
          } catch (error) {
            console.error('Session exchange failed:', error);
          }
        }
      }
      
      await checkAuth();
      setIsInitialized(true);
    };
    
    initAuth();
  }, []);

  useEffect(() => {
    if (!isInitialized || isLoading || !navigationState?.key) return;

    const inAuthGroup = segments[0] === '(auth)';

    if (!isAuthenticated && !inAuthGroup) {
      router.replace('/(auth)/login');
    } else if (isAuthenticated && inAuthGroup) {
      router.replace('/(tabs)/home');
    }
  }, [isAuthenticated, isLoading, isInitialized, segments, navigationState?.key]);

  if (!isInitialized || isLoading) {
    return <LoadingScreen message="Starting NutriOS..." />;
  }

  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="(auth)" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
  );
}

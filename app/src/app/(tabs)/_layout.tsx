import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/tabs';
import { TabBar } from '@/components/TabBar';
import { useSettings } from '@/state/store';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const onboarded = useSettings((state) => state.onboarded);
  const { colors } = useTheme();
  if (!onboarded) return <Redirect href="/onboarding" />;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.groundBottom } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="calendar" />
      <Tabs.Screen name="shops" />
      <Tabs.Screen name="saved" />
    </Tabs>
  );
}

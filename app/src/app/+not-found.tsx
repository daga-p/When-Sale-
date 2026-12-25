import { Redirect } from 'expo-router';

/** An address the app does not know, such as a mistyped link, opens Today. */
export default function NotFound() {
  return <Redirect href="/" />;
}

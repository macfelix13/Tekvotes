import { getPlatformCmsSettings } from "@/lib/cms";
import { LoginClient } from "./LoginClient";

export const revalidate = 60;

export default async function LoginPage() {
  const cms = await getPlatformCmsSettings();
  return <LoginClient authLoginImageUrl={cms.authLoginImageUrl} />;
}

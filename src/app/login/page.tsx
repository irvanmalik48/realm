import { redirect } from "next/navigation";

// Signing in now happens at Realm Accounts; old /login links forward there.
export default function LoginPage() {
  redirect("/auth/sign-in");
}

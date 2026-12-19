// auth-zone — the single base login page; the gateway routes /login here.
// After login goes to ?next= (the pre-401 path) or the default home.
import { MzLogin } from "@mz/ui-shared";

export default function LoginPage() {
  return <MzLogin brand="پلتفرم" home="/app-one/" />;
}

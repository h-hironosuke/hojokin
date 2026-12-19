import { stats } from "@/lib/catalog";
import App from "./ui/App";

export default function Page() {
  return <App stats={stats()} />;
}

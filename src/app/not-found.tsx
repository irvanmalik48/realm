import { DirectionalTransition } from "@/components/directional-transition";
import { Button } from "@/components/ui/button";
import { Undo } from "lucide-react";
import Link from "next/link";

export default function NotFound() {
  return (
    <DirectionalTransition>
      <div className="w-full max-w-3xl mx-auto p-5 gap-3 flex flex-col justify-center items-center min-h-error">
        <h2 className="text-7xl font-bold dark:font-semibold">404</h2>
        <p>There&apos;s literally nothing but homepage</p>
        <Button
          variant="outline"
          className="transition-colors flex gap-3 items-center"
          render={<Link href="/" transitionTypes={["nav-back"]} />}
        >
          <Undo className="size-5" />
          <span>Return to Homepage</span>
        </Button>
      </div>
    </DirectionalTransition>
  );
}

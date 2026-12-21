"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Listens for Sangini background notifications / reminders / memory questions
 * and immediately navigates the user to /chat so she never misses a card.
 */
export function ChatRedirectListener() {
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const handleGoToChat = () => {
      if (pathname !== "/chat") {
        router.push("/chat");
      }
    };
    window.addEventListener("sangini-goto-chat", handleGoToChat);
    return () => {
      window.removeEventListener("sangini-goto-chat", handleGoToChat);
    };
  }, [pathname, router]);

  return null;
}

"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "./client";

/**
 * Ensures every visitor has a session: anonymous sign-in on first use.
 * Anonymous users are real auth.users rows, so variant/game ownership and
 * rate limiting work the same as for registered users.
 */
export function useUser() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let mounted = true;

    (async () => {
      const { data } = await supabase.auth.getUser();
      if (data.user) {
        if (mounted) {
          setUser(data.user);
          setLoading(false);
        }
        return;
      }
      const { data: anon, error: anonError } =
        await supabase.auth.signInAnonymously();
      if (!mounted) return;
      if (anonError) {
        const keyProblem =
          anonError.message.includes("secret") || anonError.message.includes("API key");
        setError(
          keyProblem
            ? anonError.message
            : `${anonError.message} — is "Anonymous sign-ins" enabled in your Supabase dashboard?`,
        );
      } else {
        setUser(anon.user);
      }
      setLoading(false);
    })();

    return () => {
      mounted = false;
    };
  }, []);

  return { user, loading, error };
}

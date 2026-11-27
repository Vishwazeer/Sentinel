"use client";

import { ApolloProvider } from "@apollo/client";
import { useState, type ReactNode } from "react";
import { makeApolloClient } from "@/lib/graphql/client";
import { ToastProvider } from "@/components/ui/Toast";
import { PreferencesProvider } from "./Preferences";
import { AskProvider } from "@/components/ask/AskContext";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(makeApolloClient);
  return (
    <ApolloProvider client={client}>
      <PreferencesProvider>
        <ToastProvider>
          <AskProvider>{children}</AskProvider>
        </ToastProvider>
      </PreferencesProvider>
    </ApolloProvider>
  );
}

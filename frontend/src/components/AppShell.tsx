"use client";

import React from "react";
import Sidebar, { MobileSidebarProvider } from "@/components/Sidebar";
import Header from "@/components/Header";
import ChatWidget from "@/components/ChatWidget";
import { useWebSocket } from "@/hooks/useWebSocket";

export default function AppShell({ children }: { children: React.ReactNode }) {
  useWebSocket();

  return (
    <MobileSidebarProvider>
      <div className="flex h-screen bg-slate-50 overflow-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col overflow-hidden min-w-0">
          <Header />
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            {children}
          </main>
        </div>
        <ChatWidget />
      </div>
    </MobileSidebarProvider>
  );
}

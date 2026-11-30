import { createBrowserRouter, Navigate, Outlet, useLocation } from "react-router-dom"

import { hasAccessToken } from "@/lib/auth"
import { ChatProvider } from "@/contexts/chat-context"
import { WorkspaceLayout } from "@/layouts/workspace-layout"
import { ChatPage } from "@/pages/chat"
import { HomePage } from "@/pages/home"
import { FilesPage } from "@/pages/files"
import { SettingsPage } from "@/pages/settings"
import { DocumentPreviewPage } from "@/pages/document-preview"
import { LoginPage } from "@/pages/login"

function RequireAuth() {
  const location = useLocation()
  if (!hasAccessToken()) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return <Outlet />
}

function GuestOnly() {
  return hasAccessToken() ? <Navigate to="/" replace /> : <Outlet />
}

export const router = createBrowserRouter([
  {
    element: <GuestOnly />,
    children: [{ path: "/login", element: <LoginPage /> }],
  },
  {
    element: <RequireAuth />,
    children: [
      { path: "/preview/:id", element: <DocumentPreviewPage /> },
      {
        element: <ChatProvider><WorkspaceLayout /></ChatProvider>,
        children: [
          { path: "/", element: <HomePage /> },
          { path: "/chat", element: <ChatPage /> },
          { path: "/chat/:sessionId", element: <ChatPage /> },
          { path: "/files", element: <FilesPage /> },
          { path: "/settings", element: <SettingsPage /> },
        ],
      },
    ],
  },
  { path: "*", element: <Navigate to="/" replace /> },
])

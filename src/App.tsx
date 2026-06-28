import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { Toaster } from 'sonner'
import { AuthProvider } from '@/hooks/useAuth'
import { ProtectedRoute } from '@/components/ProtectedRoute'
import Home from '@/pages/Home'
import Login from '@/pages/Login'
import Register from '@/pages/Register'
import Dashboard from '@/pages/Dashboard'
import SessionEditor from '@/pages/SessionEditor'
import Participate from '@/pages/Participate'
import HostConsole from '@/pages/HostConsole'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Participant (public, join by code) */}
          <Route path="/s/:code" element={<Participate />} />

          {/* Owner (protected) */}
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/dashboard/:sessionId/edit" element={<ProtectedRoute><SessionEditor /></ProtectedRoute>} />
          <Route path="/s/:code/host" element={<ProtectedRoute><HostConsole /></ProtectedRoute>} />
        </Routes>
      </BrowserRouter>
      <Toaster theme="dark" position="top-center" richColors />
    </AuthProvider>
  )
}

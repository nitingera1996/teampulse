import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useAuth } from '@/hooks/useAuth'

export default function Register() {
  const navigate = useNavigate()
  const { signUp } = useAuth()
  const [displayName, setDisplayName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (password.length < 6) {
      setError('Password must be at least 6 characters')
      return
    }
    setBusy(true)
    try {
      await signUp(email, password, displayName)
      navigate('/dashboard')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Registration failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-sm space-y-8"
      >
        <div className="text-center space-y-2">
          <div className="text-5xl">📡</div>
          <h1 className="text-3xl font-bold text-sweet-100">Create Account</h1>
          <p className="text-surface-500 text-sm">Register to create and run feedback sessions</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            placeholder="Your name"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
            autoFocus
          />
          <Input
            type="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Input
            type="password"
            placeholder="Password (min 6 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {error && <p className="text-sm text-danger text-center">{error}</p>}
          <Button size="lg" className="w-full" disabled={busy}>
            <UserPlus className="mr-2 h-5 w-5" />
            {busy ? 'Creating account...' : 'Register'}
          </Button>
        </form>

        <p className="text-center text-sm text-surface-500">
          Already have an account?{' '}
          <Link to="/login" className="text-sweet-400 hover:text-sweet-300 underline underline-offset-4">
            Sign in
          </Link>
        </p>
        <Link
          to="/"
          className="block text-center text-sm text-surface-500 hover:text-sweet-400 transition-colors"
        >
          ← Back to home
        </Link>
      </motion.div>
    </div>
  )
}

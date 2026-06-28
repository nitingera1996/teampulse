import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'

export default function Home() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState('')

  const handleJoin = () => {
    const c = code.trim().toUpperCase()
    if (!c) {
      setError('Enter a session code')
      return
    }
    navigate(`/s/${c}`)
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-12">
      <motion.div
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="w-full max-w-sm space-y-8"
      >
        <div className="text-center space-y-3">
          <motion.div
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', delay: 0.2 }}
            className="text-6xl"
          >
            📡
          </motion.div>
          <h1 className="text-4xl font-bold bg-gradient-to-r from-sweet-300 via-sweet-400 to-sweet-600 bg-clip-text text-transparent">
            TeamPulse
          </h1>
          <p className="text-surface-500 text-sm leading-relaxed max-w-xs mx-auto">
            Gather honest feedback from your team, then triage it into clear themes —
            by hand or with AI.
          </p>
        </div>

        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="space-y-4"
        >
          <Input
            placeholder="Enter session code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase())
              setError('')
            }}
            onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
            maxLength={10}
            className="text-center text-lg font-mono tracking-widest"
            autoFocus
          />
          {error && <p className="text-sm text-danger text-center">{error}</p>}
          <Button size="lg" className="w-full" onClick={handleJoin} disabled={!code.trim()}>
            Join Session
            <ArrowRight className="ml-2 h-5 w-5" />
          </Button>
        </motion.div>

        <div className="text-center pt-4 border-t border-surface-700">
          <p className="text-sm text-surface-500 mb-3">Own a service? Run a feedback round.</p>
          <Link to="/dashboard">
            <Button variant="secondary" size="md" className="w-full">
              Owner Dashboard
            </Button>
          </Link>
        </div>
      </motion.div>
    </div>
  )
}

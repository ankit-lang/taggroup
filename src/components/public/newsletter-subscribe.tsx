'use client'

import * as React from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Loader2, Mail } from 'lucide-react'
import { subscribeNewsletter } from '@/actions/newsletter.actions'
import { NEWSLETTERS, NEWSLETTER_KEYS, type NewsletterKey } from '@/lib/newsletters'

export function NewsletterSubscribe() {
  const [email, setEmail] = React.useState('')
  const [selected, setSelected] = React.useState<NewsletterKey[]>([])
  const [isSubmitting, setIsSubmitting] = React.useState(false)
  const [result, setResult] = React.useState<{ success?: boolean; message?: string } | null>(null)

  const toggle = (key: NewsletterKey) => setSelected(prev => (prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]))

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!email) return
    if (!selected.length) {
      setResult({ success: false, message: 'Please choose at least one newsletter.' })
      return
    }

    setIsSubmitting(true)
    setResult(null)

    try {
      const formData = new FormData()
      formData.append('email', email)
      formData.append('newsletters', JSON.stringify(selected))
      
      const res = await subscribeNewsletter(formData)
      setResult(res)
      if (res.success) {
        setEmail('')
        setSelected([])
      }
    } catch (error: any) {
      setResult({ success: false, message: error?.message || 'An unexpected error occurred.' })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Card className="glass-card shadow-xl border-white/10 w-full max-w-2xl mx-auto">
      <CardHeader className="text-center pb-4">
        <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
          <Mail className="h-8 w-8 text-primary" />
        </div>
        <CardTitle className="text-3xl font-bold">Subscribe to TAG Insights</CardTitle>
        <CardDescription className="text-lg">
          Two newsletters for decision-makers — subscribe to one or both.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubscribe} className="space-y-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <Input 
              type="email" 
              placeholder="Enter your email address" 
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required 
              className="bg-background/50 h-14 text-lg"
            />
            <Button type="submit" disabled={isSubmitting || !email} className="h-14 px-8 text-lg bg-primary text-primary-foreground hover:bg-primary/90">
              {isSubmitting ? <Loader2 className="h-5 w-5 animate-spin" /> : 'Subscribe'}
            </Button>
          </div>

          <div className="pt-4 border-t border-white/10">
            <p className="text-sm font-medium mb-4 text-muted-foreground">Choose your newsletters:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {NEWSLETTER_KEYS.map(key => (
                <label key={key} htmlFor={`nl-${key}`} className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    id={`nl-${key}`}
                    checked={selected.includes(key)}
                    onChange={() => toggle(key)}
                    className="mt-1 h-4 w-4 rounded border-gray-300 text-primary focus:ring-primary accent-primary"
                  />
                  <span>
                    <span className="block text-sm font-semibold">{NEWSLETTERS[key].name} <span className="font-normal text-muted-foreground">· {NEWSLETTERS[key].day}</span></span>
                    <span className="block text-sm text-muted-foreground">{NEWSLETTERS[key].description}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {result && (
            <div className={`p-4 rounded-md text-sm text-center ${result.success ? 'bg-green-500/10 text-green-600' : 'bg-red-500/10 text-destructive'}`}>
              {result.message}
            </div>
          )}
        </form>
      </CardContent>
    </Card>
  )
}

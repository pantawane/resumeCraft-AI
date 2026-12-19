import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import type { Session } from '../types'
import { errorMessage } from '../utils/errorMessage'
import api from '../configs/api'
import { useDispatch } from '../app/hooks'
import { login } from '../app/features/authSlice'
import { Brand } from '../components/home/Banner'
import '../public.css'

export default function Login() {
  const dispatch = useDispatch()
  const [params] = useSearchParams()
  const register = params.get('state') === 'register'
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const fields = Object.fromEntries(new FormData(event.currentTarget))
      const { data } = await api.post<Session>(register ? '/api/users/register' : '/api/users/login', fields)
      localStorage.setItem('token', data.token)
      dispatch(login(data))
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return <main className="rc-shell public-site auth-page">
    <form className="rc-panel" key={String(register)} onSubmit={submit}>
      <Brand />
      <h1>{register ? 'Create your account' : 'Welcome back'}</h1>
      {register && <label>Name<input required name="name" autoComplete="name" placeholder="Name" /></label>}
      <label>Email<input required type="email" name="email" autoComplete="email" placeholder="Email id" /></label>
      <label>Password<input required type="password" name="password" placeholder="Password"
        minLength={register ? 6 : undefined} autoComplete={register ? 'new-password' : 'current-password'} /></label>
      {register && <p>Use at least six characters.</p>}
      {error && <p role="alert">{error}</p>}
      <button className="rc-button primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Sign up' : 'Login'}</button>
      {!busy && <Link className="rc-link" onClick={() => setError('')} to={register ? '/app?state=login' : '/app?state=register'}>
        {register ? 'Already registered? Log in' : 'Create an account'}
      </Link>}
    </form>
  </main>
}

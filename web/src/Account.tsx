import { useEffect, useRef, useState, type FormEvent } from 'react'
import { currentPlayer, googleLogIn, logIn, signUp, waysIn } from './player'
import { leave, listCreatures, moveIn, syncCreatures } from './gallery-store'
import './account.css'

/** Sign up, log in or log out. The native dialog keeps the focus and closes on Escape. */
export default function Account({ close }: { close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null!)
  const [player] = useState(currentPlayer)
  const [fresh, setFresh] = useState(true)
  const [busy, work] = useState(false)
  const [notice, say] = useState('')
  const [guests, count] = useState(0)
  const [bring, carry] = useState(true)
  const [ways, offer] = useState<{ google: boolean; email: boolean }>()
  useEffect(() => {
    dialog.current.showModal()
    if (player) return
    void listCreatures().then((all) => count(all.length))
    void waysIn().then(offer)
  }, [player])

  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const email = String(form.get('email')).trim(),
      password = String(form.get('password'))
    work(true)
    say('')
    try {
      const mine = fresh && bring ? await listCreatures() : []
      const joined = fresh
        ? await signUp(email, password, String(form.get('nickname')))
        : await logIn(email, password)
      if (!joined) {
        setFresh(false)
        say('Open the link in your email, then log in here.')
        return
      }
      await moveIn(mine)
      void syncCreatures()
      close()
    } catch (error) {
      say(error instanceof Error ? error.message : 'Something went wrong. Try again.')
    } finally {
      work(false)
    }
  }
  async function goodbye() {
    work(true)
    try {
      if (await leave()) close()
      else say('Some creatures are not saved yet. Check your connection and try again.')
    } catch {
      say('Could not log out. Try again.')
    }
    work(false)
  }

  const bringBox = (
    <label className="bring">
      <input type="checkbox" checked={bring} onChange={(e) => carry(e.target.checked)} />
      Bring the {guests === 1 ? 'creature' : `${guests} creatures`} from this browser
    </label>
  )
  return (
    <dialog
      ref={dialog}
      className="paper account"
      aria-labelledby="account-title"
      onClose={close}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {player ? (
        <>
          <h1 id="account-title">Hi, {player.name}!</h1>
          <p>Your creatures and race times are saved to your account.</p>
          <p role="status">{notice}</p>
          <button onClick={goodbye} disabled={busy}>
            {busy ? 'Saving...' : 'Log out'}
          </button>
        </>
      ) : (
        <>
          <h1 id="account-title">{fresh ? 'Keep your creatures' : 'Welcome back'}</h1>
          <p>{fresh ? 'Find them on any device. You can also play without an account.' : 'Your shelf is waiting.'}</p>
          {!ways && <p role="status">One moment...</p>}
          {ways && !ways.google && !ways.email && (
            <p role="status">Accounts are closed right now. You can still play as a guest.</p>
          )}
          {ways?.google && (
            <>
              <button
                className="google"
                disabled={busy}
                onClick={() => {
                  work(true)
                  googleLogIn(fresh && bring && guests > 0).catch((error: Error) => {
                    say(error.message)
                    work(false)
                  })
                }}
              >
                Continue with Google
              </button>
              {ways.email ? <p className="or">or use your email</p> : notice && <p role="alert">{notice}</p>}
            </>
          )}
          {ways?.google && !ways.email && guests > 0 && bringBox}
          {ways?.email && <form onSubmit={send} key={String(fresh)}>
            {fresh && (
              <label>
                Nickname
                <input name="nickname" required maxLength={20} autoComplete="nickname" />
              </label>
            )}
            <label>
              Email
              <input name="email" type="email" required autoComplete="email" />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                required
                minLength={fresh ? 8 : undefined}
                autoComplete={fresh ? 'new-password' : 'current-password'}
                placeholder={fresh ? '8 characters or more' : undefined}
              />
            </label>
            {fresh && guests > 0 && bringBox}
            <p role="alert">{notice}</p>
            <button disabled={busy}>{busy ? 'One moment...' : fresh ? 'Sign up' : 'Log in'}</button>
          </form>}
          {ways?.email && <button
            className="switch"
            onClick={() => {
              say('')
              setFresh(!fresh)
            }}
          >
            {fresh ? 'I have an account' : 'Make a new account'}
          </button>}
          <button className="switch" onClick={() => dialog.current.close()}>
            Play as a guest
          </button>
        </>
      )}
      <button className="account-shut" aria-label="Close" onClick={() => dialog.current.close()}>
        &times;
      </button>
    </dialog>
  )
}

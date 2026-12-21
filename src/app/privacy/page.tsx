import Link from "next/link";
export const metadata = { title: "Gym Bingo · Privacy" };

export default function Privacy() {
  return (
    <main className="app prose">
      <Link href="/" className="back">‹ Gym Bingo</Link>
      <h1>Privacy</h1>
      <p>
        Gym Bingo is an independent companion app for Hevy. It is not operated, sponsored or endorsed by Hevy.
      </p>
      <h2>What we access</h2>
      <p>
        When you connect, you grant read access to your Hevy workouts and exercises (and, if offered, your unit
        preference). Gym Bingo never creates, edits or deletes anything in your Hevy account.
      </p>
      <h2>What we keep, and for how long</h2>
      <p>
        Your Hevy sign-in tokens are stored only in an encrypted cookie in your browser. To avoid re-downloading
        your whole history on every visit, the server keeps a compact summary of your workouts (dates, exercise
        names, set types, reps and weights) for up to 30 days after your last visit. Nothing else is stored.
      </p>
      <h2>What we never do</h2>
      <p>
        We don&apos;t sell or share your data, use it for advertising, combine it with other users&apos; data, or
        use it to train AI models. Share images show which squares are filled and the short text on each one: an exercise name, a set count or a workout count, plus your Hevy profile picture if you have one. They never include dates, weights or anything else from your workouts, and they&apos;re only shared when you choose to.
      </p>
      <h2>Disconnecting</h2>
      <p>
        Tap <b>Disconnect</b> in the app to sign out and delete the cached summary immediately. You can also revoke
        access in Hevy under Settings, &ldquo;Apps and AI plugins&rdquo;.
      </p>
    </main>
  );
}

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, Mail, ShieldCheck, LockKeyhole } from "lucide-react";
import { apiRequest } from "../../services/api.js";
import "./ForgotPassword.css";

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const runRequest = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (step === 1) {
        await apiRequest("/auth/forgot-password", { method: "POST", body: { email: email.trim() } });
        setMessage("If an account exists for this email, an OTP has been sent. Check your inbox and spam folder.");
        setStep(2);
      } else if (step === 2) {
        const data = await apiRequest("/auth/verify-reset-otp", { method: "POST", body: { email: email.trim(), otp: otp.trim() } });
        setResetToken(data.resetToken);
        setMessage(data.message || "OTP verified. Create your new password.");
        setStep(3);
      } else {
        if (password.length < 8) throw new Error("Use a password with at least 8 characters.");
        if (password !== confirmPassword) throw new Error("The passwords do not match.");
        await apiRequest("/auth/reset-password", { method: "POST", body: { email: email.trim(), resetToken, password } });
        setStep(4);
        setMessage("Your password has been updated. You can now sign in with your new password.");
      }
    } catch (requestError) {
      setError(requestError.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const resendOtp = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      await apiRequest("/auth/forgot-password", { method: "POST", body: { email: email.trim() } });
      setMessage("If an account exists for this email, a fresh OTP has been sent.");
      setOtp("");
    } catch (requestError) { setError(requestError.message || "Could not resend OTP."); }
    finally { setBusy(false); }
  };

  const title = step === 1 ? "Forgot your password?" : step === 2 ? "Check your inbox" : step === 3 ? "Create a new password" : "Password updated";
  const subtitle = step === 1 ? "Enter the email associated with your Prepzo account." : step === 2 ? `Enter the six-digit code sent to ${email}.` : step === 3 ? "Choose a strong password you have not used before." : "You're all set. Your account is ready to use again.";
  const Icon = step === 1 ? Mail : step === 2 ? ShieldCheck : step === 3 ? LockKeyhole : CheckCircle2;

  return (
    <main className="reset-page">
      <div className="reset-glow reset-glow--one" aria-hidden="true" />
      <div className="reset-glow reset-glow--two" aria-hidden="true" />
      <section className="reset-card">
        <Link to="/login" className="reset-back"><ArrowLeft size={16} /> Back to sign in</Link>
        <div className="reset-icon"><Icon size={25} /></div>
        <Link to="/" className="reset-brand" aria-label="Prepzo Home">
          <span className="reset-brand-mark">P</span> Prepzo
        </Link>
        <h1>{title}</h1>
        <p className="reset-subtitle">{subtitle}</p>

        {step < 4 ? (
          <form className="reset-form" onSubmit={runRequest}>
            {step === 1 && <label>Email address<input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@domain.com" /></label>}
            {step === 2 && <label>6-digit OTP<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="000000" /></label>}
            {step === 3 && <>
              <label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" /></label>
              <label>Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Enter it again" /></label>
            </>}
            {error && <p className="reset-alert reset-alert--error" role="alert">{error}</p>}
            {message && <p className="reset-alert reset-alert--success" role="status">{message}</p>}
            <button className="reset-submit" type="submit" disabled={busy}>{busy ? "Please wait…" : step === 1 ? "Send OTP" : step === 2 ? "Verify OTP" : "Update password"}</button>
            {step === 2 && <button className="reset-text-button" type="button" onClick={resendOtp} disabled={busy}>Resend OTP</button>}
          </form>
        ) : (
          <div className="reset-finished">
            {message && <p className="reset-alert reset-alert--success" role="status">{message}</p>}
            <button className="reset-submit" type="button" onClick={() => navigate("/login", { replace: true })}>Go to sign in</button>
          </div>
        )}
        <p className="reset-footnote">For your security, reset codes expire after 10 minutes.</p>
      </section>
    </main>
  );
}

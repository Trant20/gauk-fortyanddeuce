import { validEmail } from '../lib/cart-model'
import { EMAIL_KEY } from '../lib/checkout-model'

// Pressing Checkout in the cart: check the email, remember it for this visit, and go to the checkout page.

const msg = document.querySelector<HTMLElement>('[data-cart-msg]')
const email = document.querySelector<HTMLInputElement>('[data-cart-email]')
if (msg && email) {
  window.addEventListener('fd:checkout', (e) => {
    e.preventDefault()
    if (!validEmail(email.value)) { msg.textContent = 'Enter a full email address so we can send your order confirmation.'; email.focus(); return }
    try { sessionStorage.setItem(EMAIL_KEY, email.value.trim()) } catch { msg.textContent = 'Your browser is blocking storage, which checkout needs. Please allow it and try again.'; return }
    location.assign('/checkout')
  })
}

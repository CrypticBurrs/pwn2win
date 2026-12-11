const token = new URLSearchParams(location.hash.slice(1)).get("t");
const result = new URLSearchParams(location.search).get("result");
const message = document.getElementById("message");
const title = document.getElementById("title");

if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
  const form = document.querySelector("form");
  form.elements.t.value = token;
  form.hidden = false;
  message.textContent = "Confirm this email address for your HAKCD Android beta request.";
} else if (result === "verified") {
  title.textContent = "Email verified";
  message.textContent = "Once your request is approved and you're enrolled, we'll email your Google Play invitation.";
} else if (result === "inactive") {
  title.textContent = "Link no longer active";
  message.textContent = "This link has expired or has already been used. If you haven't confirmed your email, open the newest verification message.";
}

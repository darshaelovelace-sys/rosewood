const products = [
  { id: "sunday-light", name: "Sunday Light", type: "print", label: "Art print", price: 28, size: "8 × 10 in · archival print", art: "sunrise" },
  { id: "little-bloom", name: "A Little Bloom", type: "print", label: "Art print", price: 24, size: "8 × 10 in · archival print", art: "bloom" },
  { id: "somewhere-home", name: "Somewhere, Home", type: "original", label: "One of a kind", price: 145, size: "9 × 12 in · original painting", art: "house" },
  { id: "blue-hour", name: "Blue Hour", type: "print", label: "Art print", price: 32, size: "11 × 14 in · archival print", art: "sea" },
  { id: "still-life", name: "Still Life No. 2", type: "original", label: "One of a kind", price: 180, size: "10 × 12 in · original painting", art: "vase" },
  { id: "wild-meadow", name: "Wild Meadow", type: "print", label: "Art print", price: 26, size: "8 × 10 in · archival print", art: "meadow" },
];

const storageKey = "rosewood-cart";
const checkoutApiUrl = "";
const grid = document.querySelector("#product-grid");
const cartDrawer = document.querySelector("#cart-drawer");
const backdrop = document.querySelector("#drawer-backdrop");
const cartItems = document.querySelector("#cart-items");
const cartCount = document.querySelector("#cart-count");
const drawerCount = document.querySelector("#drawer-count");
const emptyCart = document.querySelector("#cart-empty");
const drawerFooter = document.querySelector("#drawer-footer");
const checkoutButton = document.querySelector("#checkout-button");
const paymentNote = document.querySelector("#payment-note");
let cart = loadCart();
let checkoutRequestKey = "";

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter((item) =>
      products.some((product) => product.id === item.id) &&
      Number.isInteger(item.quantity) && item.quantity > 0
    );
  } catch {
    return [];
  }
}

function formatPrice(amount) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

function renderProducts(filter = "all") {
  const visible = products.filter((product) => filter === "all" || product.type === filter);
  grid.innerHTML = visible.map((product) => `
    <article class="product-card">
      <div class="product-art art-${product.art}" role="img" aria-label="Abstract sample artwork for ${product.name}" style="--art-bg: var(--art-color-${product.art})">
        <span class="product-stamp">${product.label}</span>
        <button class="quick-add" type="button" data-add="${product.id}" aria-label="Add ${product.name} to bag">+</button>
      </div>
      <div class="product-info"><h3>${product.name}</h3><p>${formatPrice(product.price)}</p></div>
      <p class="product-detail">${product.size}</p>
    </article>
  `).join("");
  document.querySelector("#results-count").textContent = `${visible.length} ${visible.length === 1 ? "piece" : "pieces"}`;
}

function saveCart() {
  checkoutRequestKey = "";
  localStorage.setItem(storageKey, JSON.stringify(cart));
  renderCart();
}

function addToCart(id) {
  const item = cart.find((entry) => entry.id === id);
  if (item) item.quantity += 1;
  else cart.push({ id, quantity: 1 });
  saveCart();
}

function updateQuantity(id, amount) {
  cart = cart
    .map((item) => item.id === id ? { ...item, quantity: item.quantity + amount } : item)
    .filter((item) => item.quantity > 0);
  saveCart();
}

function renderCart() {
  const quantity = cart.reduce((sum, item) => sum + item.quantity, 0);
  const subtotal = cart.reduce((sum, item) => {
    const product = products.find((entry) => entry.id === item.id);
    return sum + product.price * item.quantity;
  }, 0);
  cartCount.textContent = quantity;
  drawerCount.textContent = `(${quantity})`;
  emptyCart.hidden = quantity > 0;
  drawerFooter.hidden = quantity === 0;
  cartItems.innerHTML = cart.map((item) => {
    const product = products.find((entry) => entry.id === item.id);
    return `
      <div class="cart-line">
        <div class="cart-thumb art-${product.art}" style="--art-bg: var(--art-color-${product.art})" aria-hidden="true"></div>
        <div>
          <h3>${product.name}</h3><p>${formatPrice(product.price)}</p>
          <div class="quantity-control">
            <button type="button" data-quantity="${product.id}" data-change="-1" aria-label="Remove one ${product.name}">−</button>
            <span>${item.quantity}</span>
            <button type="button" data-quantity="${product.id}" data-change="1" aria-label="Add one ${product.name}">+</button>
          </div>
        </div>
        <button class="remove-item" type="button" data-remove="${product.id}">Remove</button>
      </div>
    `;
  }).join("");
  document.querySelector("#cart-subtotal").textContent = formatPrice(subtotal);
  const canCheckout = cart.length > 0 && Boolean(checkoutApiUrl);
  checkoutButton.disabled = !canCheckout;
  paymentNote.textContent = canCheckout
    ? "Secure checkout will transfer paid orders to the artist."
    : "Secure checkout is not connected yet. Configure the Stripe Connect checkout URL after deployment.";
}

function openCart() {
  cartDrawer.classList.add("is-open");
  cartDrawer.setAttribute("aria-hidden", "false");
  backdrop.hidden = false;
  document.body.classList.add("drawer-open");
  document.querySelector("#cart-close").focus();
}

function closeCart() {
  cartDrawer.classList.remove("is-open");
  cartDrawer.setAttribute("aria-hidden", "true");
  backdrop.hidden = true;
  document.body.classList.remove("drawer-open");
}

document.addEventListener("click", (event) => {
  const addButton = event.target.closest("[data-add]");
  const quantityButton = event.target.closest("[data-quantity]");
  const removeButton = event.target.closest("[data-remove]");
  if (addButton) addToCart(addButton.dataset.add);
  if (quantityButton) updateQuantity(quantityButton.dataset.quantity, Number(quantityButton.dataset.change));
  if (removeButton) {
    cart = cart.filter((item) => item.id !== removeButton.dataset.remove);
    saveCart();
  }
  const filterButton = event.target.closest("[data-filter]");
  if (filterButton) {
    document.querySelectorAll(".filter").forEach((button) => {
      const active = button === filterButton;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", String(active));
    });
    renderProducts(filterButton.dataset.filter);
  }
});

document.querySelector("#cart-open").addEventListener("click", openCart);
document.querySelector("#cart-close").addEventListener("click", closeCart);
backdrop.addEventListener("click", closeCart);
document.querySelector("#keep-browsing").addEventListener("click", closeCart);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && cartDrawer.classList.contains("is-open")) closeCart();
});
checkoutButton.addEventListener("click", async () => {
  if (!checkoutApiUrl || cart.length === 0 || checkoutButton.disabled) return;
  checkoutButton.disabled = true;
  paymentNote.textContent = "Opening secure checkout…";
  checkoutRequestKey ||= crypto.randomUUID();

  try {
    const response = await fetch(checkoutApiUrl, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "idempotency-key": checkoutRequestKey,
      },
      body: JSON.stringify({ items: cart }),
    });
    const result = await response.json();
    if (!response.ok || typeof result.url !== "string") {
      throw new Error("Checkout could not be created");
    }

    const checkoutUrl = new URL(result.url);
    if (checkoutUrl.protocol !== "https:" || checkoutUrl.hostname !== "checkout.stripe.com") {
      throw new Error("Checkout returned an invalid provider URL");
    }
    window.location.assign(checkoutUrl.href);
  } catch {
    checkoutButton.disabled = false;
    paymentNote.textContent = "Checkout could not be opened. Please try again.";
  }
});
document.querySelector("#year").textContent = new Date().getFullYear();

renderProducts();
renderCart();

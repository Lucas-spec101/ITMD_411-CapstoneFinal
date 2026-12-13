// Lucas Callahan - ITMD 411 Capstone Project
/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   1. DATA & SETTINGS
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

// Live API. If it is ever down, temporarily swap to the fallback line,
// then switch back before you submit and deploy.
const API_URL = "https://dummyjson.com/products";
// const API_URL = "products-fallback.json"; // temporary, while the live API is down

// Your own demo flags, layered on top of the real API data.
// IMPORTANT: check these ids against the real response so they match actual products.
// Need at least one onSale and at least one !inStock.
const demoOverrides = {
  1: { onSale: true, salePrice: 7.99 },
  3: { inStock: false },
  5: { onSale: true, salePrice: 5.99 },
  8: { inStock: false },
};

let products = [];          // the full, merged catalog (set once by loadProducts)
let selectedCategory = "all";
let selectedSort = "none";

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   2. DOM REFERENCES
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

const productGrid = document.getElementById("product-grid");
const statusMessage = document.getElementById("status-message");
const categoryFilter = document.getElementById("category-filter");
const priceSort = document.getElementById("price-sort");

const cartCountEl = document.getElementById("cart-count");
const cartItemsList = document.getElementById("cart-items");
const emptyCartMessage = document.getElementById("empty-cart-message");
const cartTotalEl = document.getElementById("cart-total");

const checkoutForm = document.getElementById("checkout-form");
const nameInput = document.getElementById("name");
const emailInput = document.getElementById("email");
const addressInput = document.getElementById("address");
const formError = document.getElementById("form-error");
const checkoutButton = document.getElementById("checkout-button");
const confirmationMessage = document.getElementById("confirmation-message");

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   3. SMALL HELPERS
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

// Build an element safely (textContent, never innerHTML, so API text can't inject markup)
function createEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function formatPrice(amount) {
  return "$" + amount.toFixed(2);
}

function roundMoney(amount) {
  return Math.round(amount * 100) / 100;
}

// The price a customer actually pays for a product
function getEffectivePrice(product) {
  return product.onSale ? product.salePrice : product.price;
}

function showStatus(message, isError) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("error", Boolean(isError));
}

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   4. LOADING DATA (fetch + merge + loading/error states)
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

async function loadProducts() {
  showStatus("Loading products…", false);
  productGrid.replaceChildren();

  try {
    const response = await fetch(API_URL);
    if (!response.ok) throw new Error("Bad response: " + response.status);

    const data = await response.json();
    if (!Array.isArray(data.products)) throw new Error("Unexpected data shape");

    products = data.products.map(function (item) {
      const overrides = demoOverrides[item.id] || {};
      const merged = {
        id: item.id,
        name: item.title,
        price: item.price,
        category: item.category,
        inStock: true,
        onSale: false,
        salePrice: null,
        ...overrides,
      };

      // Defensive check: a sale price must exist and be lower than the real price.
      // If not, fall back to 20% off so the page never shows a nonsense "sale".
      if (merged.onSale && (merged.salePrice === null || merged.salePrice >= merged.price)) {
        merged.salePrice = roundMoney(merged.price * 0.8);
      }
      return merged;
    });

    showStatus("", false);
    populateCategories();
    refreshGrid();
  } catch (error) {
    console.error(error);
    showStatus("Sorry, we couldn't load the products. Please check your connection and try again.", true);
  }
}

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   5. FILTER / SORT (one source of truth, no re-fetching)
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

// Fill the category dropdown from the data we already fetched
function populateCategories() {
  // Remove any old options except "All categories"
  while (categoryFilter.options.length > 1) {
    categoryFilter.remove(1);
  }

  const categories = products
    .map(function (p) { return p.category; })
    .filter(function (category, index, all) { return all.indexOf(category) === index; });

  categories.forEach(function (category) {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category.replace(/-/g, " ");
    categoryFilter.appendChild(option);
  });
}

// Returns a NEW array, so `products` itself is never reordered
function getVisibleProducts() {
  const visible = products.filter(function (p) {
    return selectedCategory === "all" || p.category === selectedCategory;
  });

  if (selectedSort === "low-high") {
    visible.sort(function (a, b) { return getEffectivePrice(a) - getEffectivePrice(b); });
  } else if (selectedSort === "high-low") {
    visible.sort(function (a, b) { return getEffectivePrice(b) - getEffectivePrice(a); });
  }
  return visible;
}

// The ONLY place the grid gets re-rendered after loading, filters/sorts both call this
function refreshGrid() {
  renderProducts(getVisibleProducts());
}

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   6. RENDERING PRODUCTS
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

function createProductCard(product) {
  const card = createEl("article", "product-card");
  if (!product.inStock) card.classList.add("out-of-stock");

  // Badge (absolutely positioned by the CSS). Out of stock wins over sale.
  if (!product.inStock) {
    card.appendChild(createEl("span", "badge badge-out", "Out of Stock"));
  } else if (product.onSale) {
    card.appendChild(createEl("span", "badge badge-sale", "Sale"));
  }

  card.appendChild(createEl("h3", "", product.name));
  card.appendChild(createEl("p", "product-category", product.category.replace(/-/g, " ")));

  // Price: show original struck through + sale price when on sale
  const priceEl = createEl("p", "product-price");
  if (product.onSale) {
    priceEl.appendChild(createEl("span", "price-original", formatPrice(product.price)));
    priceEl.appendChild(createEl("span", "price-sale", formatPrice(product.salePrice)));
  } else {
    priceEl.textContent = formatPrice(product.price);
  }
  card.appendChild(priceEl);

  card.appendChild(createEl("p", "stock-status", product.inStock ? "In Stock" : "Out of Stock"));

  const button = createEl("button", "add-to-cart", "Add to Cart");
  button.type = "button";
  button.dataset.id = product.id;
  button.disabled = !product.inStock;
  card.appendChild(button);

  return card;
}

function renderProducts(list) {
  productGrid.replaceChildren();

  if (list.length === 0) {
    productGrid.appendChild(createEl("p", "status-message", "No products match your filter."));
    return;
  }

  list.forEach(function (product) {
    productGrid.appendChild(createProductCard(product));
  });
}

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   7. THE CART OBJECT (state + behavior together)
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

const cart = {
  items: [], // each item: { id, name, price, quantity }

  addItem: function (product) {
    if (!product || !product.inStock) return; // never add out-of-stock items

    const existing = this.items.find(function (item) { return item.id === product.id; });
    if (existing) {
      existing.quantity += 1;
    } else {
      this.items.push({
        id: product.id,
        name: product.name,
        price: getEffectivePrice(product),
        quantity: 1,
      });
    }
  },

  decreaseItem: function (id) {
    const item = this.items.find(function (i) { return i.id === id; });
    if (!item) return;

    item.quantity -= 1;
    if (item.quantity <= 0) {
      // Removing the last unit removes the item entirely
      this.items = this.items.filter(function (i) { return i.id !== id; });
    }
  },

  // Remove an item completely, no matter how many of it are in the cart
  removeItem: function (id) {
    this.items = this.items.filter(function (i) { return i.id !== id; });
  },

  getTotal: function () {
    const total = this.items.reduce(function (sum, item) {
      return sum + item.price * item.quantity;
    }, 0);
    return roundMoney(total);
  },

  getItemCount: function () {
    return this.items.reduce(function (sum, item) { return sum + item.quantity; }, 0);
  },

  isEmpty: function () {
    return this.items.length === 0;
  },

  clear: function () {
    this.items = [];
  },

  // Redraw the cart panel, total, header count, and checkout button from `items`
  render: function () {
    updateCartUI();
  },
};

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   8. RENDERING THE CART
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

function createCartRow(item) {
  const row = createEl("li", "cart-item");
  row.appendChild(createEl("span", "cart-item-name", item.name));

  const controls = createEl("div", "cart-item-controls");

  const minus = createEl("button", "", "−");
  minus.type = "button";
  minus.dataset.id = item.id;
  minus.dataset.action = "decrease";
  minus.setAttribute("aria-label", "Decrease quantity of " + item.name);

  const qty = createEl("span", "cart-item-qty", String(item.quantity));

  const plus = createEl("button", "", "+");
  plus.type = "button";
  plus.dataset.id = item.id;
  plus.dataset.action = "increase";
  plus.setAttribute("aria-label", "Increase quantity of " + item.name);

  const remove = createEl("button", "remove-item", "×");
  remove.type = "button";
  remove.dataset.id = item.id;
  remove.dataset.action = "remove";
  remove.setAttribute("aria-label", "Remove " + item.name + " from cart");

  controls.append(minus, qty, plus, remove);

  controls.append(minus, qty, plus);
  row.appendChild(controls);

  row.appendChild(
    createEl("span", "cart-item-subtotal", formatPrice(roundMoney(item.price * item.quantity)))
  );
  return row;
}

// One function keeps every cart-related part of the page in sync
function updateCartUI() {
  cartItemsList.replaceChildren();
  cart.items.forEach(function (item) {
    cartItemsList.appendChild(createCartRow(item));
  });

  emptyCartMessage.hidden = !cart.isEmpty();
  cartTotalEl.textContent = formatPrice(cart.getTotal());
  cartCountEl.textContent = cart.getItemCount();
  checkoutButton.disabled = cart.isEmpty();
}

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   9. EVENT LISTENERS
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

// Add to Cart (one listener on the grid handles every card's button)
productGrid.addEventListener("click", function (event) {
  const button = event.target.closest(".add-to-cart");
  if (!button) return;

  const id = Number(button.dataset.id);
  const product = products.find(function (p) { return p.id === id; });

  cart.addItem(product);
  confirmationMessage.textContent = ""; // starting a new order clears the old confirmation
  updateCartUI();
});

// Quantity buttons inside the cart
cartItemsList.addEventListener("click", function (event) {
  const button = event.target.closest("button");
  if (!button) return;

  const id = Number(button.dataset.id);
  if (button.dataset.action === "decrease") {
    cart.decreaseItem(id);
  } else if (button.dataset.action === "increase") {
    const product = products.find(function (p) { return p.id === id; });
    cart.addItem(product);
  } else if (button.dataset.action === "remove") {
    cart.removeItem(id);
  }
  updateCartUI();
});

// Header cart button: jump straight to the cart (handy on phones, where the cart is far down)
document.getElementById("cart-toggle").addEventListener("click", function () {
  const cartPanel = document.getElementById("cart-panel");
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  cartPanel.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  cartPanel.focus({ preventScroll: true }); // moves keyboard/screen-reader focus to the cart too

  // Flash the cart so the click is visible even when the cart is already on screen (desktop)
  cartPanel.classList.remove("cart-flash");
  void cartPanel.offsetWidth; // restart the animation if clicked twice in a row
  cartPanel.classList.add("cart-flash");
  setTimeout(function () { cartPanel.classList.remove("cart-flash"); }, 1000);
});

// Filter and sort re-render from the data already in memory (no re-fetch)
categoryFilter.addEventListener("change", function () {
  selectedCategory = categoryFilter.value;
  refreshGrid();
});

priceSort.addEventListener("change", function () {
  selectedSort = priceSort.value;
  refreshGrid();
});

// Checkout form
checkoutForm.addEventListener("submit", function (event) {
  event.preventDefault(); // stay on the page
  confirmationMessage.textContent = "";

  if (cart.isEmpty()) {
    formError.textContent = "Your cart is empty. Add something before checking out.";
    return;
  }

  const name = nameInput.value.trim();
  const email = emailInput.value.trim();
  const address = addressInput.value.trim();

  const missing = [];
  if (!name) missing.push("name");
  if (!email) missing.push("email");
  if (!address) missing.push("shipping address");

  if (missing.length > 0) {
    formError.textContent = "Please fill in: " + missing.join(", ") + ".";
    return;
  }

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    formError.textContent = "Please enter a valid email address.";
    return;
  }

  // Valid: capture the order summary BEFORE clearing the cart
  const count = cart.getItemCount();
  const total = cart.getTotal();

  formError.textContent = "";
  confirmationMessage.textContent =
    "Thank you, " + name + "! Your order of " + count +
    (count === 1 ? " item" : " items") + " totaling " + formatPrice(total) + " has been placed.";

  cart.clear();
  checkoutForm.reset();
  updateCartUI();
});

/* ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   10. START THE APP
   vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv */

updateCartUI(); // show the empty-cart state right away
loadProducts();
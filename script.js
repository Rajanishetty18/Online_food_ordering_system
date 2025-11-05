document.addEventListener("DOMContentLoaded", function () {
    // Registration Logic
    const registerForm = document.getElementById("registerForm");
    if (registerForm) {
        registerForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            let username = document.getElementById("username").value;
            let email = document.getElementById("email").value;
            let password = document.getElementById("password").value;

            if (username && email && password) {
                try {
                    const response = await fetch("http://localhost:3000/register", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ name: username, email, password })
                    });

                    const data = await response.json();
                    if (!response.ok) throw new Error(data.error || "Registration failed");

                    alert("Registration successful! Redirecting to login page.");
                    sessionStorage.setItem("registeredUser", data.user.name);
                    sessionStorage.setItem("registeredEmail", data.user.email);

                    setTimeout(() => {
                        window.location.href = "login.html";
                    }, 1000);
                } catch (error) {
                    alert("Registration failed: " + error.message);
                }
            } else {
                alert("Please fill in all required fields.");
            }
        });
    }

    // Login Logic
    const loginForm = document.getElementById("loginForm");
    if (loginForm) {
        loginForm.addEventListener("submit", async function (event) {
            event.preventDefault();

            let loginUsername = document.getElementById("loginUsername").value;
            let loginPassword = document.getElementById("loginPassword").value;

            if (!loginUsername || !loginPassword) {
                alert("Please enter both email and password.");
                return;
            }

            try {
                const response = await fetch("http://localhost:3000/login", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ email: loginUsername, password: loginPassword })
                });

                const data = await response.json();
                if (!response.ok) throw new Error(data.error || "Login failed");

                if (data.success) {
                    showToast("Login successful! Redirecting...");

                    sessionStorage.setItem("loggedInUser", data.user.name);
                    sessionStorage.setItem("userId", data.user.id);
                    sessionStorage.setItem("userEmail", data.user.email);

                    if (data.user.email === "admin@example.com") {
                        window.location.href = "admin.html";
                    } else {
                        window.location.href = "home.html";
                    }
                }
            } catch (error) {
                alert("Login failed: " + error.message);
            }
        });
    }

    // Link to login page
    const showLoginLink = document.getElementById("showLoginLink");
    if (showLoginLink) {
        showLoginLink.addEventListener("click", function () {
            window.location.href = "login.html";
        });
    }

    // Home Page Logic
    if (window.location.pathname.endsWith("home.html")) {
        const loggedInUser = sessionStorage.getItem("loggedInUser");
        if (!loggedInUser) {
            window.location.href = "login.html";
        } else {
            const usernameDisplay = document.getElementById("usernameDisplay");
            if (usernameDisplay) {
                usernameDisplay.innerText = loggedInUser;
            }
        }
    }

    // Logout Logic
    const logoutBtn = document.getElementById("logoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", function () {
            sessionStorage.clear();
            showToast("You have been logged out!");
            window.location.href = "index.html";
        });
    }

    // Place Order Logic
    const placeOrderBtn = document.getElementById("PlaceOrderBtn");
    if (placeOrderBtn) {
        placeOrderBtn.addEventListener("click", async function () {
            let cart = JSON.parse(sessionStorage.getItem("cart")) || [];
            let loggedInUser = sessionStorage.getItem("loggedInUser");
            let loggedInEmail = sessionStorage.getItem("userEmail");
            let tableNumber = document.getElementById("tableNumber")?.value || "";
            let phone_number = document.getElementById("phone_number")?.value || "";
            if (!loggedInUser || !loggedInEmail) {
                alert("You need to log in first!");
                window.location.href = "login.html";
                return;
            }

            if (cart.length === 0) {
                showToast("Your cart is empty.");
                return;
            }

            let totalAmount = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

            const newOrder = {
                username: loggedInUser,
                email: loggedInEmail,
                orderDetails: cart,
                totalAmount: totalAmount,
                tableNumber: tableNumber,
                phone_number:phone_number
            };

            try {
                const response = await fetch("http://localhost:3000/place-order", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(newOrder)
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(errorData.error || "Failed to place order");
                }

                const data = await response.json();
                showToast(data.message || "Order placed!");
                sessionStorage.removeItem("cart");
                window.location.href = "home.html";
            } catch (error) {
                alert("Order failed: " + error.message);
            }
        });
    }

    // Fetch Orders Logic
    const orderList = document.getElementById("order-list");
    if (orderList) {
        fetchOrders();
    }
});

// Add to Cart Logic
function addToCart(item) {
    let cart = JSON.parse(sessionStorage.getItem("cart")) || [];
    const existingItem = cart.find(cartItem => cartItem.name === item.name);

    if (existingItem) {
        existingItem.quantity += 1;
    } else {
        cart.push({
            name: item.name,
            price: parseFloat(item.price),
            quantity: 1,
            image: item.image || ""
        });
    }

    sessionStorage.setItem("cart", JSON.stringify(cart));
    showToast(`${item.name} added to cart!`);
}

// Toast Notification
function showToast(message, duration = 3000) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.className = "toast show";
    setTimeout(() => {
        toast.className = toast.className.replace("show", "");
    }, duration);
}

// Fetch and display all orders 
async function fetchOrders() {
    try {
        const response = await fetch("http://localhost:3000/get-orders");
        const orders = await response.json();

        const orderList = document.getElementById("order-list");
        orderList.innerHTML = ""; // Clear old orders

        orders.forEach(order => {
            const orderItem = document.createElement("li");
            orderItem.innerHTML = `<strong>${order.customer}</strong>: ${order.item_name} x ${order.quantity} — ₹${order.total_amount} <span>(${order.status})</span>`;
            orderList.appendChild(orderItem);
        });
    } catch (error) {
        console.error("Error fetching orders:", error);
    }
}

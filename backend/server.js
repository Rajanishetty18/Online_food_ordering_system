const express = require('express');
const mysql = require('mysql2/promise');
const cors = require('cors');
const bodyParser = require('body-parser');
const bcrypt = require('bcrypt');
require("dotenv").config(); // Load .env

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Database Connection
const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

// Twilio Setup
const twilio = require("twilio");
const twilioClient = twilio(process.env.TWILIO_ACCOUNT_SID, process.env.TWILIO_AUTH_TOKEN);
const twilioPhoneNumber = process.env.TWILIO_PHONE_NUMBER;
const adminPhoneNumber = process.env.ADMIN_PHONE_NUMBER;

// Fetch Orders for Admin
app.get("/get-orders", async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT 
        o.id AS order_id,
        u.name AS customer,
        o.total_amount,
        o.status,
        o.table_number,
        o.phone_number,
        f.name AS item_name,
        oi.quantity
      FROM orders o
      JOIN users u ON o.user_id = u.id
      JOIN order_items oi ON o.id = oi.order_id
      JOIN food_items f ON oi.food_id = f.id
      ORDER BY o.id DESC
    `);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: "Database error: " + err.message });
  }
});

// Register
const saltRounds = 10;
app.post("/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ error: "All fields are required." });
  }

  const hashedPassword = await bcrypt.hash(password, saltRounds);

  try {
    const [result] = await db.query(
      "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
      [name, email, hashedPassword]
    );
    res.status(200).json({ message: "User registered successfully." });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Login
app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  try {
    const [results] = await db.query('SELECT * FROM users WHERE email = ?', [email]);
    if (results.length === 0) return res.status(401).json({ error: 'User not found' });

    const user = results[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: 'Incorrect password' });

    res.json({ success: true, user: { id: user.id, name: user.name, email: user.email }});
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Place Order
app.post('/place-order', async (req, res) => {
  let connection;
  try {
    const { username, email, orderDetails, totalAmount, tableNumber, phone_number } = req.body;

    const [userResults] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
    if (userResults.length === 0) return res.status(404).json({ error: 'User not found' });

    const userId = userResults[0].id;
    connection = await db.getConnection();
    await connection.beginTransaction();

    const [orderResult] = await connection.query(
      'INSERT INTO orders (user_id, total_amount, status, table_number, phone_number) VALUES (?, ?, ?, ?, ?)',
      [userId, totalAmount, 'pending', tableNumber, phone_number]
    );
    const orderId = orderResult.insertId;

    const foodNames = orderDetails.map(item => item.name);
    const placeholders = foodNames.map(() => '?').join(',');
    const [foodResults] = await connection.query(
      `SELECT id, name FROM food_items WHERE name IN (${placeholders})`,
      foodNames
    );

    const foodMap = {};
    foodResults.forEach(f => (foodMap[f.name] = f.id));

    const orderItemsData = orderDetails.map(item => [orderId, foodMap[item.name], item.quantity || 1]);

    if (orderItemsData.length > 0) {
      const orderPlaceholders = orderItemsData.map(() => '(?, ?, ?)').join(', ');
      const flatValues = orderItemsData.flat();
      await connection.query(
        `INSERT INTO order_items (order_id, food_id, quantity) VALUES ${orderPlaceholders}`,
        flatValues
      );
    }

    await connection.commit();

    // Send SMS to Admin
    const orderedItems = orderDetails.map(item => `${item.name} x${item.quantity || 1}`).join(', ');
    const adminMessage = `New Order by ${username} | ${orderedItems} | ₹${totalAmount} | Table ${tableNumber}`;

    twilioClient.messages.create({
      body: adminMessage,
      from: twilioPhoneNumber,
      to: adminPhoneNumber
    });

    res.json({ success: true, message: 'Order placed successfully' });
  } catch (err) {
    if (connection) await connection.rollback();
    res.status(500).json({ error: err.message });
  } finally {
    if (connection) connection.release();
  }
});

// Update Order Status
app.put('/api/orders/update/:id', async (req, res) => {
  try {
    await db.query('UPDATE orders SET status = ? WHERE id = ?', [req.body.status, req.params.id]);
    res.json({ message: 'Order updated' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete Order
app.delete('/api/orders/delete/:id', async (req, res) => {
  try {
    await db.query('DELETE FROM order_items WHERE order_id = ?', [req.params.id]);
    await db.query('DELETE FROM orders WHERE id = ?', [req.params.id]);
    res.json({ message: 'Order deleted' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Add Food Item
app.post('/api/food-items', async (req, res) => {
  try {
    const { name, category, price, description } = req.body;
    await db.query(
      'INSERT INTO food_items (name, category, price, description) VALUES (?, ?, ?, ?)',
      [name, category, price, description || null]
    );
    res.json({ message: 'Food item added' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start Server
app.listen(3000, "0.0.0.0", () => {
  console.log("Server running at http://localhost:3000");
});

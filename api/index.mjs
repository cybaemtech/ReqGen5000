// server/vercel.ts
import "dotenv/config";
import express from "express";

// server/routes.ts
import { createServer } from "http";

// server/storage.ts
import { randomUUID as randomUUID2 } from "crypto";

// server/mysql-storage.ts
import mysql from "mysql2/promise";
import { randomUUID } from "crypto";
var MySQLStorage = class {
  pool;
  constructor() {
    this.pool = mysql.createPool({
      host: process.env.MYSQL_HOST || "localhost",
      port: parseInt(process.env.MYSQL_PORT || "3306"),
      user: process.env.MYSQL_USER || "root",
      password: process.env.MYSQL_PASSWORD || "",
      database: process.env.MYSQL_DATABASE || "reqgen_db",
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
    this.initializeTables();
  }
  async initializeTables() {
    try {
      const connection = await this.pool.getConnection();
      await connection.query(`
        CREATE TABLE IF NOT EXISTS users (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          username VARCHAR(255) NOT NULL UNIQUE,
          email VARCHAR(255) NOT NULL UNIQUE,
          password TEXT NOT NULL,
          role VARCHAR(50) NOT NULL,
          name TEXT NOT NULL
        )
      `);
      await connection.query(`
        CREATE TABLE IF NOT EXISTS documents (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          name TEXT NOT NULL,
          type TEXT NOT NULL,
          content TEXT NOT NULL,
          original_note TEXT NOT NULL,
          refined_note TEXT,
          company_name TEXT,
          project_name TEXT,
          status TEXT DEFAULT 'pending',
          client_message TEXT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          last_updated_at TIMESTAMP NULL,
          updated_by TEXT,
          previous_content TEXT
        )
      `);
      await connection.query(`
        CREATE TABLE IF NOT EXISTS settings (
          id VARCHAR(36) PRIMARY KEY DEFAULT (UUID()),
          company_name TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          phone TEXT NOT NULL DEFAULT '',
          email TEXT NOT NULL DEFAULT '',
          api_key TEXT NOT NULL DEFAULT '',
          logo MEDIUMTEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
      `);
      await connection.query(`
        ALTER TABLE settings MODIFY COLUMN logo MEDIUMTEXT NOT NULL DEFAULT ''
      `);
      await connection.query(`
        INSERT INTO settings (id, company_name, address, phone, email, api_key, logo)
        SELECT UUID(), '', '', '', '', '', ''
        WHERE NOT EXISTS (SELECT 1 FROM settings LIMIT 1)
      `);
      await connection.query(`
        INSERT INTO users (id, username, email, password, role, name)
        SELECT UUID(), 'analyst', 'analyst@reqgen.com', 'analyst123', 'analyst', 'Business Analyst'
        WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'analyst@reqgen.com')
      `);
      await connection.query(`
        INSERT INTO users (id, username, email, password, role, name)
        SELECT UUID(), 'admin', 'admin@reqgen.com', 'admin123', 'admin', 'System Administrator'
        WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'admin@reqgen.com')
      `);
      await connection.query(`
        INSERT INTO users (id, username, email, password, role, name)
        SELECT UUID(), 'client', 'client@reqgen.com', 'client123', 'client', 'Client User'
        WHERE NOT EXISTS (SELECT 1 FROM users WHERE email = 'client@reqgen.com')
      `);
      connection.release();
      console.log("\u2705 MySQL tables initialized successfully");
      console.log("\u2705 Default demo users created (analyst, admin, client)");
    } catch (error) {
      console.error("\u274C MySQL table initialization failed:", error);
    }
  }
  async getUser(id) {
    const [rows] = await this.pool.query(
      "SELECT * FROM users WHERE id = ?",
      [id]
    );
    return rows[0];
  }
  async getUserByUsername(username) {
    const [rows] = await this.pool.query(
      "SELECT * FROM users WHERE username = ?",
      [username]
    );
    return rows[0];
  }
  async getUserByEmail(email) {
    const [rows] = await this.pool.query(
      "SELECT * FROM users WHERE email = ?",
      [email]
    );
    return rows[0];
  }
  async createUser(user) {
    const id = randomUUID();
    await this.pool.query(
      "INSERT INTO users (id, username, email, password, role, name) VALUES (?, ?, ?, ?, ?, ?)",
      [id, user.username, user.email, user.password, user.role, user.name]
    );
    return { id, ...user };
  }
  async login(email, password, role) {
    const [rows] = await this.pool.query(
      "SELECT * FROM users WHERE email = ? AND password = ? AND role = ?",
      [email, password, role]
    );
    return rows.length > 0 ? rows[0] : null;
  }
  async createDocument(document) {
    const id = randomUUID();
    const createdAt = /* @__PURE__ */ new Date();
    await this.pool.query(
      `INSERT INTO documents 
       (id, name, type, content, original_note, refined_note, company_name, project_name, status, client_message, created_at, last_updated_at, updated_by, previous_content) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        document.name,
        document.type,
        document.content,
        document.originalNote,
        document.refinedNote || null,
        document.companyName || null,
        document.projectName || null,
        document.status || "pending",
        document.clientMessage || null,
        createdAt,
        null,
        null,
        null
      ]
    );
    return {
      id,
      name: document.name,
      type: document.type,
      content: document.content,
      originalNote: document.originalNote,
      refinedNote: document.refinedNote || null,
      companyName: document.companyName || null,
      projectName: document.projectName || null,
      status: document.status || "pending",
      clientMessage: document.clientMessage || null,
      createdAt,
      lastUpdatedAt: null,
      updatedBy: null,
      previousContent: null
    };
  }
  async getDocument(id) {
    const [rows] = await this.pool.query(
      "SELECT * FROM documents WHERE id = ?",
      [id]
    );
    if (rows.length === 0) return void 0;
    const row = rows[0];
    return {
      id: row.id,
      name: row.name,
      type: row.type,
      content: row.content,
      originalNote: row.original_note,
      refinedNote: row.refined_note,
      companyName: row.company_name,
      projectName: row.project_name,
      status: row.status || "pending",
      clientMessage: row.client_message,
      createdAt: new Date(row.created_at),
      lastUpdatedAt: row.last_updated_at ? new Date(row.last_updated_at) : null,
      updatedBy: row.updated_by,
      previousContent: row.previous_content
    };
  }
  async getAllDocuments() {
    const [rows] = await this.pool.query(
      "SELECT * FROM documents ORDER BY created_at DESC"
    );
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      type: row.type,
      content: row.content,
      originalNote: row.original_note,
      refinedNote: row.refined_note,
      companyName: row.company_name,
      projectName: row.project_name,
      status: row.status || "pending",
      clientMessage: row.client_message,
      createdAt: new Date(row.created_at),
      lastUpdatedAt: row.last_updated_at ? new Date(row.last_updated_at) : null,
      updatedBy: row.updated_by,
      previousContent: row.previous_content
    }));
  }
  async updateDocument(id, updates, updatedBy, userRole) {
    const existingDoc = await this.getDocument(id);
    if (!existingDoc) {
      return void 0;
    }
    const fields = [];
    const values = [];
    if (updates.name !== void 0) {
      fields.push("name = ?");
      values.push(updates.name);
    }
    if (updates.type !== void 0) {
      fields.push("type = ?");
      values.push(updates.type);
    }
    if (updates.content !== void 0) {
      fields.push("content = ?");
      values.push(updates.content);
    }
    if (updates.originalNote !== void 0) {
      fields.push("original_note = ?");
      values.push(updates.originalNote);
    }
    if (updates.refinedNote !== void 0) {
      fields.push("refined_note = ?");
      values.push(updates.refinedNote);
    }
    if (updates.companyName !== void 0) {
      fields.push("company_name = ?");
      values.push(updates.companyName);
    }
    if (updates.projectName !== void 0) {
      fields.push("project_name = ?");
      values.push(updates.projectName);
    }
    if (updates.status !== void 0) {
      fields.push("status = ?");
      values.push(updates.status);
    }
    if (updates.clientMessage !== void 0) {
      fields.push("client_message = ?");
      values.push(updates.clientMessage);
    }
    const isAdminOrAnalyst = userRole === "admin" || userRole === "analyst";
    if (updates.content !== void 0 && updates.content !== existingDoc.content && isAdminOrAnalyst && existingDoc.previousContent === null) {
      fields.push("previous_content = ?");
      values.push(existingDoc.content);
    }
    fields.push("last_updated_at = ?");
    values.push(/* @__PURE__ */ new Date());
    fields.push("updated_by = ?");
    values.push(updatedBy || null);
    if (fields.length === 0) {
      return this.getDocument(id);
    }
    values.push(id);
    await this.pool.query(
      `UPDATE documents SET ${fields.join(", ")} WHERE id = ?`,
      values
    );
    return this.getDocument(id);
  }
  async deleteDocument(id) {
    const [result] = await this.pool.query(
      "DELETE FROM documents WHERE id = ?",
      [id]
    );
    return result.affectedRows > 0;
  }
  async getSettings() {
    const [rows] = await this.pool.query(
      "SELECT * FROM settings LIMIT 1"
    );
    if (rows.length === 0) {
      const id = randomUUID();
      const updatedAt = /* @__PURE__ */ new Date();
      await this.pool.query(
        `INSERT INTO settings (id, company_name, address, phone, email, api_key, logo, updated_at) 
         VALUES (?, '', '', '', '', '', '', ?)`,
        [id, updatedAt]
      );
      return {
        id,
        companyName: "",
        address: "",
        phone: "",
        email: "",
        apiKey: "",
        logo: "",
        updatedAt
      };
    }
    const row = rows[0];
    return {
      id: row.id,
      companyName: row.company_name || "",
      address: row.address || "",
      phone: row.phone || "",
      email: row.email || "",
      apiKey: row.api_key || "",
      logo: row.logo || "",
      updatedAt: new Date(row.updated_at)
    };
  }
  async updateSettings(settings2) {
    const updatedAt = /* @__PURE__ */ new Date();
    await this.pool.query(
      `UPDATE settings SET 
       company_name = ?,
       address = ?,
       phone = ?,
       email = ?,
       api_key = ?,
       logo = ?,
       updated_at = ?
       WHERE id = (SELECT id FROM settings LIMIT 1)`,
      [
        settings2.companyName || "",
        settings2.address || "",
        settings2.phone || "",
        settings2.email || "",
        settings2.apiKey || "",
        settings2.logo || "",
        updatedAt
      ]
    );
    return this.getSettings();
  }
  async getAllUsers() {
    throw new Error("getAllUsers not implemented in MySQLStorage");
  }
  async createNotification(_notification) {
    throw new Error("createNotification not implemented in MySQLStorage");
  }
  async getNotificationsForUser(_userId, _userRole) {
    throw new Error("getNotificationsForUser not implemented in MySQLStorage");
  }
  async markNotificationRead(_notificationId, _userId) {
    throw new Error("markNotificationRead not implemented in MySQLStorage");
  }
  async markAllNotificationsRead(_userId) {
    throw new Error("markAllNotificationsRead not implemented in MySQLStorage");
  }
  async close() {
    await this.pool.end();
  }
};

// server/storage.ts
import { readFileSync, writeFileSync, existsSync } from "fs";
import { join } from "path";
var STORAGE_FILE = join(process.cwd(), ".storage-data.json");
var MemStorage = class {
  users;
  documents;
  settings;
  notifications;
  userNotifications;
  constructor() {
    this.users = /* @__PURE__ */ new Map();
    this.documents = /* @__PURE__ */ new Map();
    this.notifications = /* @__PURE__ */ new Map();
    this.userNotifications = /* @__PURE__ */ new Map();
    this.settings = {
      id: randomUUID2(),
      companyName: "",
      address: "",
      phone: "",
      email: "",
      apiKey: "",
      logo: "",
      updatedAt: /* @__PURE__ */ new Date()
    };
    this.loadFromFile();
    this.initializeDefaultUsers();
  }
  loadFromFile() {
    try {
      if (existsSync(STORAGE_FILE)) {
        const data = JSON.parse(readFileSync(STORAGE_FILE, "utf-8"));
        if (data.settings) {
          this.settings = {
            ...data.settings,
            updatedAt: new Date(data.settings.updatedAt)
          };
        }
        if (data.documents) {
          data.documents.forEach((doc) => {
            this.documents.set(doc.id, {
              ...doc,
              createdAt: new Date(doc.createdAt),
              lastUpdatedAt: doc.lastUpdatedAt ? new Date(doc.lastUpdatedAt) : null
            });
          });
        }
        console.log("\u2705 Loaded saved data from file (.storage-data.json)");
      }
    } catch (error) {
      console.error("\u26A0\uFE0F  Failed to load from file:", error);
    }
  }
  saveToFile() {
    try {
      const data = {
        settings: this.settings,
        users: Array.from(this.users.values()),
        documents: Array.from(this.documents.values()),
        notifications: Array.from(this.notifications.values()),
        userNotifications: Array.from(this.userNotifications.values())
      };
      writeFileSync(STORAGE_FILE, JSON.stringify(data, null, 2), "utf-8");
    } catch (error) {
      console.error("\u26A0\uFE0F  Failed to save to file:", error);
    }
  }
  initializeDefaultUsers() {
    const analyst = {
      id: randomUUID2(),
      username: "analyst",
      email: "analyst@reqgen.com",
      password: "analyst123",
      role: "analyst",
      name: "Business Analyst"
    };
    this.users.set(analyst.id, analyst);
    const admin = {
      id: randomUUID2(),
      username: "admin",
      email: "admin@reqgen.com",
      password: "admin123",
      role: "admin",
      name: "System Administrator"
    };
    this.users.set(admin.id, admin);
    const client = {
      id: randomUUID2(),
      username: "client",
      email: "client@reqgen.com",
      password: "client123",
      role: "client",
      name: "Client User"
    };
    this.users.set(client.id, client);
    console.log("\u2705 Default demo users created (analyst, admin, client)");
  }
  async getUser(id) {
    return this.users.get(id);
  }
  async getUserByUsername(username) {
    return Array.from(this.users.values()).find(
      (user) => user.username === username
    );
  }
  async getUserByEmail(email) {
    return Array.from(this.users.values()).find(
      (user) => user.email === email
    );
  }
  async createUser(insertUser) {
    const id = randomUUID2();
    const user = { ...insertUser, id };
    this.users.set(id, user);
    return user;
  }
  async login(email, password, role) {
    const user = Array.from(this.users.values()).find(
      (u) => u.email === email && u.password === password && u.role === role
    );
    return user || null;
  }
  async createDocument(insertDocument) {
    const id = randomUUID2();
    const document = {
      ...insertDocument,
      refinedNote: insertDocument.refinedNote ?? null,
      companyName: insertDocument.companyName ?? null,
      projectName: insertDocument.projectName ?? null,
      status: insertDocument.status ?? "pending",
      clientMessage: insertDocument.clientMessage ?? null,
      id,
      createdAt: /* @__PURE__ */ new Date(),
      lastUpdatedAt: null,
      updatedBy: null,
      previousContent: null
    };
    this.documents.set(id, document);
    this.saveToFile();
    return document;
  }
  async getDocument(id) {
    return this.documents.get(id);
  }
  async getAllDocuments() {
    return Array.from(this.documents.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
  }
  async updateDocument(id, updates, updatedBy, userRole) {
    const existingDoc = this.documents.get(id);
    if (!existingDoc) {
      return void 0;
    }
    let previousContent = existingDoc.previousContent;
    const isAdminOrAnalyst = userRole === "admin" || userRole === "analyst";
    if (updates.content !== void 0 && updates.content !== existingDoc.content && isAdminOrAnalyst && existingDoc.previousContent === null) {
      previousContent = existingDoc.content;
    }
    const updatedDoc = {
      ...existingDoc,
      ...updates,
      id: existingDoc.id,
      createdAt: existingDoc.createdAt,
      lastUpdatedAt: /* @__PURE__ */ new Date(),
      updatedBy: updatedBy || null,
      previousContent
    };
    this.documents.set(id, updatedDoc);
    return updatedDoc;
  }
  async deleteDocument(id) {
    return this.documents.delete(id);
  }
  async getSettings() {
    return this.settings;
  }
  async updateSettings(insertSettings) {
    this.settings = {
      ...this.settings,
      ...insertSettings,
      updatedAt: /* @__PURE__ */ new Date()
    };
    this.saveToFile();
    return this.settings;
  }
  async getAllUsers() {
    return Array.from(this.users.values());
  }
  async createNotification(insertNotification) {
    const id = randomUUID2();
    const notification = {
      ...insertNotification,
      documentId: insertNotification.documentId ?? null,
      documentName: insertNotification.documentName ?? null,
      creatorRole: insertNotification.creatorRole ?? null,
      id,
      createdAt: /* @__PURE__ */ new Date()
    };
    this.notifications.set(id, notification);
    const users2 = Array.from(this.users.values());
    const targetRole = insertNotification.targetRole;
    const targetUsers = users2.filter(
      (user) => targetRole === "all" || user.role === targetRole
    );
    for (const user of targetUsers) {
      const userNotificationId = randomUUID2();
      const userNotification = {
        id: userNotificationId,
        notificationId: id,
        userId: user.id,
        isRead: "false",
        readAt: null
      };
      this.userNotifications.set(userNotificationId, userNotification);
    }
    return notification;
  }
  async getNotificationsForUser(userId, userRole) {
    const userNotifs = Array.from(this.userNotifications.values()).filter((un) => un.userId === userId);
    const result = [];
    for (const userNotif of userNotifs) {
      const notification = this.notifications.get(userNotif.notificationId);
      if (notification) {
        result.push({
          ...notification,
          isRead: userNotif.isRead,
          readAt: userNotif.readAt
        });
      }
    }
    return result.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }
  async markNotificationRead(notificationId, userId) {
    const userNotif = Array.from(this.userNotifications.values()).find((un) => un.notificationId === notificationId && un.userId === userId);
    if (!userNotif) {
      return false;
    }
    const updated = {
      ...userNotif,
      isRead: "true",
      readAt: /* @__PURE__ */ new Date()
    };
    this.userNotifications.set(userNotif.id, updated);
    return true;
  }
  async markAllNotificationsRead(userId) {
    const userNotifs = Array.from(this.userNotifications.values()).filter((un) => un.userId === userId);
    for (const userNotif of userNotifs) {
      const updated = {
        ...userNotif,
        isRead: "true",
        readAt: /* @__PURE__ */ new Date()
      };
      this.userNotifications.set(userNotif.id, updated);
    }
    return true;
  }
};
var USE_MYSQL = process.env.USE_MYSQL === "true";
var storage = USE_MYSQL ? new MySQLStorage() : new MemStorage();
console.log(`\u{1F4E6} Storage initialized: ${USE_MYSQL ? "MySQL Database" : "In-Memory (Temporary)"}`);
if (!USE_MYSQL) {
  console.log(`\u2705 Default demo users created (analyst, admin, client)`);
}

// shared/schema.ts
import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
var users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: text("username").notNull().unique(),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  role: text("role").notNull(),
  name: text("name").notNull()
});
var insertUserSchema = createInsertSchema(users).pick({
  username: true,
  email: true,
  password: true,
  role: true,
  name: true
});
var documents = pgTable("documents", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: text("name").notNull(),
  type: text("type").notNull(),
  content: text("content").notNull(),
  originalNote: text("original_note").notNull(),
  refinedNote: text("refined_note"),
  companyName: text("company_name"),
  projectName: text("project_name"),
  status: text("status").notNull().default("pending"),
  clientMessage: text("client_message"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  lastUpdatedAt: timestamp("last_updated_at"),
  updatedBy: text("updated_by"),
  previousContent: text("previous_content")
});
var insertDocumentSchema = createInsertSchema(documents).omit({
  id: true,
  createdAt: true,
  lastUpdatedAt: true,
  updatedBy: true,
  previousContent: true
}).extend({
  refinedNote: z.string().nullable(),
  companyName: z.string().nullable(),
  projectName: z.string().nullable(),
  status: z.enum(["pending", "approved", "needs_changes"]).default("pending"),
  clientMessage: z.string().nullable()
});
var settings = pgTable("settings", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  companyName: text("company_name").notNull().default(""),
  address: text("address").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  apiKey: text("api_key").notNull().default(""),
  logo: text("logo").notNull().default(""),
  updatedAt: timestamp("updated_at").notNull().defaultNow()
});
var insertSettingsSchema = createInsertSchema(settings).omit({
  id: true,
  updatedAt: true
}).extend({
  companyName: z.string().default(""),
  address: z.string().default(""),
  phone: z.string().default(""),
  email: z.string().default(""),
  apiKey: z.string().default(""),
  logo: z.string().default("")
});
var notifications = pgTable("notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  title: text("title").notNull(),
  message: text("message").notNull(),
  targetRole: text("target_role").notNull(),
  // "admin", "analyst", or "all"
  documentId: varchar("document_id"),
  documentName: text("document_name"),
  creatorRole: text("creator_role"),
  // Role of user who triggered the notification
  createdAt: timestamp("created_at").notNull().defaultNow()
});
var insertNotificationSchema = createInsertSchema(notifications).omit({
  id: true,
  createdAt: true
});
var userNotifications = pgTable("user_notifications", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  notificationId: varchar("notification_id").notNull(),
  userId: varchar("user_id").notNull(),
  isRead: text("is_read").notNull().default("false"),
  // "false" or "true"
  readAt: timestamp("read_at")
});
var insertUserNotificationSchema = createInsertSchema(userNotifications).omit({
  id: true
});

// server/email.ts
import nodemailer from "nodemailer";
var transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT || "587"),
  secure: process.env.SMTP_PORT === "465",
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASSWORD
  }
});
async function sendEmail(options) {
  const mailOptions = {
    from: process.env.SMTP_FROM_EMAIL,
    to: options.to,
    subject: options.subject,
    text: options.text,
    html: options.html,
    attachments: options.attachments
  };
  await transporter.sendMail(mailOptions);
}

// server/routes.ts
import htmlPdf from "html-pdf-node";
import multer from "multer";
function requireRole(allowedRoles) {
  return (req, res, next) => {
    const userRole = req.headers["x-user-role"];
    if (!userRole) {
      res.status(401).json({ error: "Unauthorized - No user role provided" });
      return;
    }
    if (!allowedRoles.includes(userRole)) {
      res.status(403).json({ error: "Forbidden - Insufficient permissions" });
      return;
    }
    next();
  };
}
async function registerRoutes(app2) {
  app2.post("/api/login", async (req, res) => {
    try {
      const { email, password, role } = req.body;
      const user = await storage.login(email, password, role);
      if (!user) {
        res.status(401).json({ error: "Invalid email, password, or role" });
        return;
      }
      res.json({
        success: true,
        user: {
          email: user.email,
          role: user.role,
          name: user.name
        }
      });
    } catch (error) {
      console.error("Login error:", error);
      res.status(500).json({ error: "Login failed" });
    }
  });
  app2.post("/api/documents", requireRole(["admin", "analyst"]), async (req, res) => {
    try {
      const validatedData = insertDocumentSchema.parse(req.body);
      const document = await storage.createDocument(validatedData);
      res.json(document);
    } catch (error) {
      res.status(400).json({ error: "Invalid document data" });
    }
  });
  app2.get("/api/documents", async (req, res) => {
    try {
      const documents2 = await storage.getAllDocuments();
      res.json(documents2);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch documents" });
    }
  });
  app2.get("/api/documents/:id", async (req, res) => {
    try {
      const document = await storage.getDocument(req.params.id);
      if (!document) {
        res.status(404).json({ error: "Document not found" });
        return;
      }
      res.json(document);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch document" });
    }
  });
  app2.patch("/api/documents/:id", requireRole(["admin", "analyst", "client"]), async (req, res) => {
    try {
      const userRole = req.headers["x-user-role"];
      const userName = req.headers["x-user-name"];
      let updateData = req.body;
      let shouldCreateNotification = false;
      let notificationTitle = "";
      let notificationMessage = "";
      if (userRole === "client") {
        const allowedStatuses = ["approved", "needs_changes", "pending"];
        if (updateData.status && !allowedStatuses.includes(updateData.status)) {
          res.status(400).json({ error: "Invalid status value" });
          return;
        }
        updateData = {
          status: updateData.status,
          clientMessage: updateData.clientMessage || null
        };
        if (updateData.status === "approved" || updateData.status === "needs_changes") {
          shouldCreateNotification = true;
          if (updateData.status === "approved") {
            notificationTitle = "Document Approved";
            notificationMessage = `Document has been approved by client`;
          } else {
            notificationTitle = "Changes Requested";
            notificationMessage = `Client has requested changes to the document`;
          }
        }
      }
      const document = await storage.updateDocument(req.params.id, updateData, userName, userRole);
      if (!document) {
        res.status(404).json({ error: "Document not found" });
        return;
      }
      if (shouldCreateNotification) {
        await storage.createNotification({
          title: notificationTitle,
          message: notificationMessage,
          targetRole: "all",
          // Send to both admin and analyst
          documentId: document.id,
          documentName: document.name,
          creatorRole: "client"
        });
      }
      res.json(document);
    } catch (error) {
      res.status(500).json({ error: "Failed to update document" });
    }
  });
  app2.delete("/api/documents/:id", requireRole(["admin", "analyst"]), async (req, res) => {
    try {
      const success = await storage.deleteDocument(req.params.id);
      if (!success) {
        res.status(404).json({ error: "Document not found" });
        return;
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to delete document" });
    }
  });
  app2.get("/api/settings", async (req, res) => {
    try {
      const settings2 = await storage.getSettings();
      res.json(settings2);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch settings" });
    }
  });
  app2.put("/api/settings", requireRole(["admin"]), async (req, res) => {
    try {
      console.log("Received settings data:", JSON.stringify(req.body, null, 2));
      const validatedData = insertSettingsSchema.parse(req.body);
      console.log("Validated settings data:", JSON.stringify(validatedData, null, 2));
      const settings2 = await storage.updateSettings(validatedData);
      res.json(settings2);
    } catch (error) {
      console.error("Settings validation error:", error);
      res.status(400).json({ error: "Invalid settings data" });
    }
  });
  app2.post("/api/generate-pdf", async (req, res) => {
    try {
      const { documentHtml, documentName } = req.body;
      if (!documentHtml) {
        res.status(400).json({ error: "Missing document HTML" });
        return;
      }
      const pdfOptions = {
        format: "A4",
        printBackground: true,
        margin: {
          top: "20mm",
          bottom: "20mm",
          left: "15mm",
          right: "15mm"
        },
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
      };
      if (process.env.PUPPETEER_EXECUTABLE_PATH) {
        pdfOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
      }
      const file = { content: documentHtml };
      const pdfBuffer = await htmlPdf.generatePdf(file, pdfOptions);
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${documentName || "document"}.pdf"`);
      res.send(pdfBuffer);
    } catch (error) {
      console.error("PDF generation error:", error);
      res.status(500).json({ error: error.message || "Failed to generate PDF" });
    }
  });
  app2.post("/api/send-email", requireRole(["admin", "analyst"]), async (req, res) => {
    try {
      const { recipient, subject, message, documentHtml, documentName } = req.body;
      if (!recipient || !subject || !documentHtml) {
        res.status(400).json({ error: "Missing required fields" });
        return;
      }
      const escapeHtml = (text2) => {
        return text2.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
      };
      const safeMessage = message ? escapeHtml(message) : "Please find the attached document.";
      const emailBody = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #333;">Document Attached</h2>
          <p style="color: #666; line-height: 1.6;">
            ${safeMessage}
          </p>
          <p style="color: #666; line-height: 1.6;">
            The document is attached as a PDF file. You can:
          </p>
          <ul style="color: #666; line-height: 1.6;">
            <li>Open it directly in your PDF viewer</li>
            <li>Print it for your records</li>
            <li>Save it on your device</li>
          </ul>
          <p style="color: #999; font-size: 12px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px;">
            This email was sent from ReqGen Document Management System
          </p>
        </div>
      `;
      const pdfOptions = {
        format: "A4",
        printBackground: true,
        margin: {
          top: "20mm",
          bottom: "20mm",
          left: "15mm",
          right: "15mm"
        },
        args: ["--no-sandbox", "--disable-setuid-sandbox"]
      };
      if (process.env.PUPPETEER_EXECUTABLE_PATH) {
        pdfOptions.executablePath = process.env.PUPPETEER_EXECUTABLE_PATH;
      }
      const file = { content: documentHtml };
      const pdfBuffer = await htmlPdf.generatePdf(file, pdfOptions);
      const filename = documentName ? `${documentName}.pdf` : "document.pdf";
      await sendEmail({
        to: recipient,
        subject,
        text: message || "Please find the attached document.",
        html: emailBody,
        attachments: [
          {
            filename,
            content: pdfBuffer,
            contentType: "application/pdf"
          }
        ]
      });
      res.json({ success: true, message: "Email sent successfully" });
    } catch (error) {
      console.error("Email sending error:", error);
      res.status(500).json({ error: error.message || "Failed to send email" });
    }
  });
  const upload = multer({ storage: multer.memoryStorage() });
  app2.post("/api/vakyansh-transcribe", upload.single("audio"), async (req, res) => {
    try {
      if (!req.file) {
        res.status(400).json({ error: "No audio file provided" });
        return;
      }
      const language = req.body.language || "hi";
      const audioBuffer = req.file.buffer;
      console.log(`Vakyansh transcription request - Language: ${language}, Original audio size: ${audioBuffer.length} bytes, Format: ${req.file.mimetype}`);
      const supportedFormats = [
        "audio/wav",
        "audio/wave",
        "audio/x-wav",
        "audio/mpeg",
        "audio/mp3",
        "audio/flac",
        "audio/x-flac",
        "audio/webm",
        "audio/ogg",
        "audio/opus",
        "audio/m4a",
        "audio/x-m4a",
        "audio/mp4",
        "audio/aac",
        "audio/x-aac"
      ];
      const isSupported = supportedFormats.some((format) => req.file.mimetype.includes(format.split("/")[1]) || req.file.mimetype === format);
      if (!isSupported) {
        console.error(`Unsupported audio format: ${req.file.mimetype}`);
        res.status(400).json({
          error: "Unsupported audio format",
          details: `The format ${req.file.mimetype} is not supported. Please upload WAV, MP3, FLAC, M4A, or WEBM files.`,
          supportedFormats: ["WAV", "MP3", "FLAC", "M4A", "WEBM", "OGG"]
        });
        return;
      }
      const base64Audio = audioBuffer.toString("base64");
      let audioFormat = "wav";
      if (req.file.mimetype.includes("mpeg") || req.file.mimetype.includes("mp3")) {
        audioFormat = "mp3";
      } else if (req.file.mimetype.includes("flac")) {
        audioFormat = "flac";
      } else if (req.file.mimetype.includes("m4a") || req.file.mimetype.includes("mp4")) {
        audioFormat = "mp3";
      }
      console.log(`Using audio format: ${audioFormat} for mimetype: ${req.file.mimetype}`);
      const vakyanshUrl = `https://cdac.ulcacontrib.org/asr/v1/recognize/${language}`;
      const vakyanshPayload = {
        config: {
          language: {
            sourceLanguage: language
          },
          transcriptionFormat: {
            value: "transcript"
          },
          audioFormat
        },
        audio: [
          {
            audioContent: base64Audio
          }
        ]
      };
      console.log(`Calling Vakyansh API: ${vakyanshUrl} with format: ${audioFormat}`);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 6e4);
      let response;
      try {
        response = await fetch(vakyanshUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(vakyanshPayload),
          signal: controller.signal
        });
      } catch (fetchError) {
        clearTimeout(timeout);
        console.error("Vakyansh fetch failed, attempting fallback:", fetchError);
        try {
          console.log(`Attempting fallback transcription via Python backend...`);
          const pythonBackendUrl = process.env.PYTHON_BACKEND_URL || "http://localhost:5000";
          const formData = new FormData();
          const audioBlob = new Blob([audioBuffer], { type: req.file.mimetype });
          formData.append("audio", audioBlob, req.file.originalname);
          const pythonResponse = await fetch(`${pythonBackendUrl}/api/transcribe`, {
            method: "POST",
            body: formData
          });
          if (pythonResponse.ok) {
            const pythonResult = await pythonResponse.json();
            console.log("Fallback transcription successful via Python/Whisper");
            return res.json({
              success: true,
              transcription: pythonResult.transcript || pythonResult.text,
              language: pythonResult.language,
              source: "fallback-whisper"
            });
          }
        } catch (fallbackError) {
          console.error("Fallback transcription also failed:", fallbackError);
        }
        res.status(503).json({
          error: "Transcription service unreachable",
          details: "Failed to connect to primary transcription service. The service might be down.",
          technical: fetchError.message
        });
        return;
      }
      clearTimeout(timeout);
      if (!response.ok) {
        let errorText = "";
        try {
          errorText = await response.text();
        } catch (e) {
          errorText = "Could not read error response";
        }
        console.error("Vakyansh API error:", response.status, errorText);
        if (response.status >= 500) {
          try {
            console.log(`Vakyansh returned ${response.status}, attempting fallback transcription...`);
            const pythonBackendUrl = process.env.PYTHON_BACKEND_URL || "http://localhost:5000";
            const formData = new FormData();
            const audioBlob = new Blob([audioBuffer], { type: req.file.mimetype });
            formData.append("audio", audioBlob, req.file.originalname);
            const pythonResponse = await fetch(`${pythonBackendUrl}/api/transcribe`, {
              method: "POST",
              body: formData
            });
            if (pythonResponse.ok) {
              const pythonResult = await pythonResponse.json();
              console.log("Fallback transcription successful via Python/Whisper");
              return res.json({
                success: true,
                transcription: pythonResult.transcript || pythonResult.text,
                language: pythonResult.language,
                source: "fallback-whisper"
              });
            }
          } catch (fallbackError) {
            console.error("Fallback transcription also failed:", fallbackError);
          }
        }
        res.status(response.status).json({
          error: "Transcription service error",
          details: `Vakyansh API returned ${response.status}. The service might be busy or the file size too large.`,
          vakyanshError: errorText.substring(0, 200)
        });
        return;
      }
      const result = await response.json();
      console.log("Vakyansh API response:", JSON.stringify(result, null, 2));
      const transcription = result.output?.[0]?.source || result.output?.[0]?.text || "";
      if (!transcription) {
        console.error("No transcription in response:", result);
        res.status(500).json({
          error: "No transcription received",
          details: "The audio could not be transcribed. The audio may be too quiet, unclear, or in an unsupported language. Please try speaking more clearly or use a different audio file."
        });
        return;
      }
      console.log(`Transcription successful - Language: ${language}, Text: "${transcription}"`);
      res.json({
        success: true,
        transcription,
        language: result.config?.language?.sourceLanguage || language
      });
    } catch (error) {
      console.error("Vakyansh transcription error:", error);
      let errorMessage = "Transcription failed";
      let errorDetails = error.message;
      if (error.name === "AbortError") {
        errorMessage = "Transcription timeout";
        errorDetails = "The transcription service took too long to respond. Please try again with shorter audio.";
      }
      res.status(500).json({
        error: errorMessage,
        details: errorDetails
      });
    }
  });
  app2.get("/api/notifications", async (req, res) => {
    try {
      const userId = req.headers["x-user-id"];
      const userRole = req.headers["x-user-role"];
      if (!userId || !userRole) {
        res.status(401).json({ error: "Unauthorized - No user information provided" });
        return;
      }
      const notifications2 = await storage.getNotificationsForUser(userId, userRole);
      res.json(notifications2);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch notifications" });
    }
  });
  app2.patch("/api/notifications/:id/read", async (req, res) => {
    try {
      const userId = req.headers["x-user-id"];
      if (!userId) {
        res.status(401).json({ error: "Unauthorized - No user ID provided" });
        return;
      }
      const success = await storage.markNotificationRead(req.params.id, userId);
      if (!success) {
        res.status(404).json({ error: "Notification not found" });
        return;
      }
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to mark notification as read" });
    }
  });
  app2.patch("/api/notifications/read-all", async (req, res) => {
    try {
      const userId = req.headers["x-user-id"];
      if (!userId) {
        res.status(401).json({ error: "Unauthorized - No user ID provided" });
        return;
      }
      await storage.markAllNotificationsRead(userId);
      res.json({ success: true });
    } catch (error) {
      res.status(500).json({ error: "Failed to mark all notifications as read" });
    }
  });
  const httpServer = createServer(app2);
  return httpServer;
}

// server/vercel.ts
var app = express();
app.use(express.json({ limit: "50mb" }));
app.use(express.urlencoded({ limit: "50mb", extended: false }));
var initialized = null;
function ensureInitialized() {
  if (!initialized) {
    initialized = registerRoutes(app).then(() => void 0);
  }
  return initialized;
}
async function handler(req, res) {
  await ensureInitialized();
  return app(req, res);
}
export {
  handler as default
};

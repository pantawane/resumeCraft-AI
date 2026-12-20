import type { Response } from 'express';
import type { Body } from '../types/http.js';
import { jwtSecret } from '../configs/runtime.js';
type Credentials = { name: string; email: string; password: string };
import User from "../models/User.js";
import bcrypt from 'bcrypt'
import jwt from "jsonwebtoken";
import Resume from "../models/Resume.js";

const generateToken = (userId: string) => {
    const token = jwt.sign({ userId }, jwtSecret, { expiresIn: '7d' })
    return token;
}

// controller for user registration
// POST: /api/users/register
export const registerUser = async (req: Body<Credentials>, res: Response) => {
    const { name, email, password } = req.body ?? {};

    // ✅ Validate input
    if (![name, email, password].every(value => typeof value === 'string' && value.trim())) {
        return res.status(400).json({ message: 'All fields are required' })
    }

    if (password.length < 6) {
        return res.status(400).json({ message: 'Password must be at least 6 characters' })
    }

    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ message: 'Please enter a valid email' })
    }
    if (Buffer.byteLength(password, 'utf8') > 72) {
        return res.status(400).json({ message: 'Password exceeds the 72-byte limit. Use a shorter password.' })
    }

    // ✅ Check if user already exists
    const existingUser = await User.findOne({ email })
    if (existingUser) {
        return res.status(409).json({ message: 'Email already registered. Please login.' })
    }

    // ✅ Create new user
    const hashedPassword = await bcrypt.hash(password, 10)
    const newUser = await User.create({
        name, email, password: hashedPassword
    })

    // ✅ Return success
    const token = generateToken(newUser._id.toString())
    const { password: _hash, ...account } = newUser.toObject();

    return res.status(201).json({
        message: 'Account created successfully!',
        token,
        user: account
    })
}

// controller for user login
// POST: /api/users/login
export const loginUser = async (req: Body<Credentials>, res: Response) => {
    const { email, password } = req.body ?? {};

    // ✅ Validate input
    if (![email, password].every(value => typeof value === 'string' && value.trim())) {
        return res.status(400).json({ message: 'Email and password are required' })
    }

    // ✅ Check if user exists
    const user = await User.findOne({ email })
    if (!user) {
        return res.status(401).json({ message: 'Invalid email or password' })
    }

    // ✅ Check if password is correct
    const isMatch = await bcrypt.compare(password, user.password)
    if (!isMatch) {
        return res.status(401).json({ message: 'Invalid email or password' })
    }

    // ✅ Return success
    const token = generateToken(user._id.toString())
    const { password: _hash, ...account } = user.toObject();

    return res.status(200).json({
        message: 'Login successful!',
        token,
        user: account
    })
}

// controller for getting user by id
// GET: /api/users/data
export const getUserById = async (req: Body<Credentials>, res: Response) => {
    const userId = req.userId;

    // ✅ Check if user exists
    const user = await User.findById(userId).select('-password')
    if (!user) {
        return res.status(404).json({ message: 'User not found' })
    }

    return res.status(200).json({ user })
}

// controller for getting user resumes
// GET: /api/users/resumes
export const getUserResumes = async (req: Body<Credentials>, res: Response) => {
    const userId = req.userId;

    const resumes = await Resume.find({ userId })
        .select('title template accent_color updatedAt createdAt')
        .sort({ updatedAt: -1 })

    return res.status(200).json({ resumes })
}

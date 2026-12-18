import type { RequestHandler } from 'express';
import { jwtSecret } from '../configs/runtime.js';
import jwt from 'jsonwebtoken';

const protect: RequestHandler = async (req, res, next) => {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
    if(!token){
        return res.status(401).json({message: 'Unauthorized'});
    }
    try {
        const decoded = jwt.verify(token, jwtSecret, { algorithms: ['HS256'] });
        if (typeof decoded === 'string' || typeof decoded.userId !== 'string' || !/^[0-9a-f]{24}$/i.test(decoded.userId)) {
            return res.status(401).json({ message: 'Unauthorized' });
        }
        req.userId = decoded.userId;
        next();
    } catch (error) {
        return res.status(401).json({message: 'Unauthorized'});
    }
}

export default protect;

const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./database.js');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = 'clave_secreta_para_jwt'; // En producción, usa variable de entorno

// Middleware
app.use(cors());
app.use(express.json());

// Ruta de prueba
app.get('/', (req, res) => {
    res.json({ message: 'API del Sistema Educativo' });
});

// Registrar usuario
app.post('/api/register', async (req, res) => {
    try {
        const { nombre, email, password, role } = req.body;
        
        // Validar datos
        if (!nombre || !email || !password || !role) {
            return res.status(400).json({ error: 'Todos los campos son requeridos' });
        }
        
        if (!['profesor', 'alumno'].includes(role)) {
            return res.status(400).json({ error: 'Rol inválido' });
        }
        
        // Verificar si el usuario ya existe
        db.get('SELECT * FROM usuarios WHERE email = ?', [email], async (err, user) => {
            if (err) {
                return res.status(500).json({ error: 'Error en la base de datos' });
            }
            
            if (user) {
                return res.status(400).json({ error: 'El usuario ya existe' });
            }
            
            // Hashear contraseña
            const hashedPassword = await bcrypt.hash(password, 10);
            
            // Insertar usuario
            db.run(
                'INSERT INTO usuarios (nombre, email, password, role) VALUES (?, ?, ?, ?)',
                [nombre, email, hashedPassword, role],
                function(err) {
                    if (err) {
                        return res.status(500).json({ error: 'Error al crear usuario' });
                    }
                    
                    res.status(201).json({ 
                        message: 'Usuario registrado exitosamente',
                        userId: this.lastID 
                    });
                }
            );
        });
    } catch (error) {
        res.status(500).json({ error: 'Error interno del servidor' });
    }
});

// Login de usuario
app.post('/api/login', (req, res) => {
    const { email, password } = req.body;
    
    // Validar datos
    if (!email || !password) {
        return res.status(400).json({ error: 'Email y contraseña son requeridos' });
    }
    
    // Buscar usuario
    db.get('SELECT * FROM usuarios WHERE email = ?', [email], async (err, user) => {
        if (err) {
            return res.status(500).json({ error: 'Error en la base de datos' });
        }
        
        if (!user) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }
        
        // Verificar contraseña
        const validPassword = await bcrypt.compare(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Credenciales inválidas' });
        }
        
        // Crear token JWT
        const token = jwt.sign(
            { 
                id: user.id, 
                email: user.email, 
                role: user.role,
                nombre: user.nombre 
            }, 
            JWT_SECRET, 
            { expiresIn: '24h' }
        );
        
        res.json({ 
            message: 'Login exitoso', 
            token,
            user: {
                id: user.id,
                nombre: user.nombre,
                email: user.email,
                role: user.role
            }
        });
    });
});

// Middleware para verificar token
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.status(401).json({ error: 'Token requerido' });
    }
    
    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Token inválido' });
        }
        req.user = user;
        next();
    });
};

// Ruta protegida - Obtener perfil
app.get('/api/profile', authenticateToken, (req, res) => {
    res.json({ 
        message: 'Perfil del usuario',
        user: req.user
    });
});

// Ruta para profesores
app.get('/api/profesor/dashboard', authenticateToken, (req, res) => {
    if (req.user.role !== 'profesor') {
        return res.status(403).json({ error: 'Acceso no autorizado' });
    }
    
    // Obtener datos del profesor
    db.get('SELECT * FROM usuarios WHERE id = ?', [req.user.id], (err, user) => {
        if (err) {
            return res.status(500).json({ error: 'Error en la base de datos' });
        }
        
        // Obtener cursos del profesor
        db.all('SELECT * FROM cursos WHERE profesor_id = ?', [req.user.id], (err, cursos) => {
            if (err) {
                return res.status(500).json({ error: 'Error en la base de datos' });
            }
            
            res.json({
                message: 'Dashboard del profesor',
                profesor: user,
                cursos: cursos || []
            });
        });
    });
});

// Ruta para alumnos
app.get('/api/alumno/dashboard', authenticateToken, (req, res) => {
    if (req.user.role !== 'alumno') {
        return res.status(403).json({ error: 'Acceso no autorizado' });
    }
    
    // Obtener datos del alumno
    db.get('SELECT * FROM usuarios WHERE id = ?', [req.user.id], (err, user) => {
        if (err) {
            return res.status(500).json({ error: 'Error en la base de datos' });
        }
        
        // Obtener cursos del alumno
        db.all(
            `SELECT c.* FROM cursos c 
             JOIN inscripciones i ON c.id = i.curso_id 
             WHERE i.alumno_id = ?`,
            [req.user.id],
            (err, cursos) => {
                if (err) {
                    return res.status(500).json({ error: 'Error en la base de datos' });
                }
                
                res.json({
                    message: 'Dashboard del alumno',
                    alumno: user,
                    cursos: cursos || []
                });
            }
        );
    });
});

// Ruta para crear un curso (solo profesores)
app.post('/api/cursos', authenticateToken, (req, res) => {
    if (req.user.role !== 'profesor') {
        return res.status(403).json({ error: 'Solo los profesores pueden crear cursos' });
    }
    
    const { nombre, descripcion } = req.body;
    
    if (!nombre) {
        return res.status(400).json({ error: 'El nombre del curso es requerido' });
    }
    
    db.run(
        'INSERT INTO cursos (nombre, descripcion, profesor_id) VALUES (?, ?, ?)',
        [nombre, descripcion || '', req.user.id],
        function(err) {
            if (err) {
                return res.status(500).json({ error: 'Error al crear curso' });
            }
            
            res.status(201).json({ 
                message: 'Curso creado exitosamente',
                cursoId: this.lastID 
            });
        }
    );
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`Servidor corriendo en http://localhost:${PORT}`);
    console.log('Endpoints disponibles:');
    console.log(`  POST /api/register - Registrar usuario`);
    console.log(`  POST /api/login - Iniciar sesión`);
    console.log(`  GET /api/profile - Perfil (requiere token)`);
    console.log(`  GET /api/profesor/dashboard - Dashboard profesor`);
    console.log(`  GET /api/alumno/dashboard - Dashboard alumno`);
    console.log(`  POST /api/cursos - Crear curso (solo profesores)`);
});
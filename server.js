const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./database.js');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret';

// Middleware
app.use(cors({
  origin: "*", // luego puedes poner tu GitHub Pages
  methods: ["GET", "POST"],
  allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json());

// Ruta de prueba
app.get('/', (req, res) => {
  res.json({ message: 'API del Sistema Educativo funcionando' });
});

// Registrar usuario
app.post('/api/register', async (req, res) => {
  try {
    const { nombre, email, password, role } = req.body;

    if (!nombre || !email || !password || !role) {
      return res.status(400).json({ error: 'Todos los campos son requeridos' });
    }

    if (!['profesor', 'alumno'].includes(role)) {
      return res.status(400).json({ error: 'Rol inválido' });
    }

    db.get('SELECT * FROM usuarios WHERE email = ?', [email], async (err, user) => {
      if (err) return res.status(500).json({ error: 'Error en la base de datos' });
      if (user) return res.status(400).json({ error: 'El usuario ya existe' });

      const hashedPassword = await bcrypt.hash(password, 10);

      db.run(
        'INSERT INTO usuarios (nombre, email, password, role) VALUES (?, ?, ?, ?)',
        [nombre, email, hashedPassword, role],
        function (err) {
          if (err) return res.status(500).json({ error: 'Error al crear usuario' });

          res.status(201).json({
            message: 'Usuario registrado exitosamente',
            userId: this.lastID
          });
        }
      );
    });
  } catch {
    res.status(500).json({ error: 'Error interno del servidor' });
  }
});

// Login
app.post('/api/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email y contraseña son requeridos' });
  }

  db.get('SELECT * FROM usuarios WHERE email = ?', [email], async (err, user) => {
    if (err) return res.status(500).json({ error: 'Error en la base de datos' });
    if (!user) return res.status(401).json({ error: 'Credenciales inválidas' });

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) return res.status(401).json({ error: 'Credenciales inválidas' });

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, nombre: user.nombre },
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

// Middleware JWT
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ error: 'Token requerido' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(403).json({ error: 'Token inválido' });
    req.user = user;
    next();
  });
};

// Perfil
app.get('/api/profile', authenticateToken, (req, res) => {
  res.json({ user: req.user });
});

// Dashboard profesor
app.get('/api/profesor/dashboard', authenticateToken, (req, res) => {
  if (req.user.role !== 'profesor') {
    return res.status(403).json({ error: 'Acceso no autorizado' });
  }

  db.all(
    'SELECT * FROM cursos WHERE profesor_id = ?',
    [req.user.id],
    (err, cursos) => {
      if (err) return res.status(500).json({ error: 'Error en la base de datos' });

      res.json({ cursos: cursos || [] });
    }
  );
});

// Dashboard alumno
app.get('/api/alumno/dashboard', authenticateToken, (req, res) => {
  if (req.user.role !== 'alumno') {
    return res.status(403).json({ error: 'Acceso no autorizado' });
  }

  db.all(
    `SELECT c.* FROM cursos c
     JOIN inscripciones i ON c.id = i.curso_id
     WHERE i.alumno_id = ?`,
    [req.user.id],
    (err, cursos) => {
      if (err) return res.status(500).json({ error: 'Error en la base de datos' });

      res.json({ cursos: cursos || [] });
    }
  );
});

// Crear curso
app.post('/api/cursos', authenticateToken, (req, res) => {
  if (req.user.role !== 'profesor') {
    return res.status(403).json({ error: 'Solo profesores pueden crear cursos' });
  }

  const { nombre, descripcion } = req.body;
  if (!nombre) return res.status(400).json({ error: 'Nombre requerido' });

  db.run(
    'INSERT INTO cursos (nombre, descripcion, profesor_id) VALUES (?, ?, ?)',
    [nombre, descripcion || '', req.user.id],
    function (err) {
      if (err) return res.status(500).json({ error: 'Error al crear curso' });

      res.status(201).json({ cursoId: this.lastID });
    }
  );
});

// Start
app.listen(PORT, () => {
  console.log(`API corriendo en puerto ${PORT}`);
});

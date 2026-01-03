const sqlite3 = require('sqlite3').verbose();

// Crear o conectar a la base de datos
const db = new sqlite3.Database('./database.sqlite', (err) => {
    if (err) {
        console.error('Error al conectar a la base de datos:', err.message);
    } else {
        console.log('Conectado a la base de datos SQLite');
        createTables();
    }
});

// Crear tablas si no existen
function createTables() {
    // Tabla de usuarios
    db.run(`
        CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            role TEXT NOT NULL CHECK(role IN ('profesor', 'alumno')),
            fecha_registro TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
    
    // Tabla de cursos
    db.run(`
        CREATE TABLE IF NOT EXISTS cursos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            nombre TEXT NOT NULL,
            descripcion TEXT,
            profesor_id INTEGER NOT NULL,
            fecha_creacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (profesor_id) REFERENCES usuarios(id)
        )
    `);
    
    // Tabla de inscripciones (alumnos en cursos)
    db.run(`
        CREATE TABLE IF NOT EXISTS inscripciones (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alumno_id INTEGER NOT NULL,
            curso_id INTEGER NOT NULL,
            fecha_inscripcion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (alumno_id) REFERENCES usuarios(id),
            FOREIGN KEY (curso_id) REFERENCES cursos(id),
            UNIQUE(alumno_id, curso_id)
        )
    `);
    
    // Tabla de calificaciones
    db.run(`
        CREATE TABLE IF NOT EXISTS calificaciones (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            alumno_id INTEGER NOT NULL,
            curso_id INTEGER NOT NULL,
            tarea TEXT NOT NULL,
            calificacion REAL NOT NULL,
            fecha_calificacion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (alumno_id) REFERENCES usuarios(id),
            FOREIGN KEY (curso_id) REFERENCES cursos(id)
        )
    `);
    
    // Insertar datos de ejemplo si las tablas están vacías
    setTimeout(() => {
        insertSampleData();
    }, 1000);
}

// Insertar datos de ejemplo
function insertSampleData() {
    // Verificar si ya hay usuarios
    db.get('SELECT COUNT(*) as count FROM usuarios', (err, row) => {
        if (err) return;
        
        if (row.count === 0) {
            console.log('Insertando datos de ejemplo...');
            
            // Insertar usuarios de ejemplo (contraseñas: profesor123 y alumno123)
            const usuarios = [
                ['Carlos Pérez', 'profesor@ejemplo.com', '$2a$10$N9qo8uLOickgx2ZMRZoMy.Mrq5Y5Fd.rXjD2fZ.3NoYQWvZ4FgQ6S', 'profesor'],
                ['Ana García', 'alumno@ejemplo.com', '$2a$10$N9qo8uLOickgx2ZMRZoMy.Mrq5Y5Fd.rXjD2fZ.3NoYQWvZ4FgQ6S', 'alumno'],
                ['María López', 'alumno2@ejemplo.com', '$2a$10$N9qo8uLOickgx2ZMRZoMy.Mrq5Y5Fd.rXjD2fZ.3NoYQWvZ4FgQ6S', 'alumno']
            ];
            
            usuarios.forEach(usuario => {
                db.run(
                    'INSERT INTO usuarios (nombre, email, password, role) VALUES (?, ?, ?, ?)',
                    usuario
                );
            });
            
            // Insertar cursos después de que se inserten los usuarios
            setTimeout(() => {
                db.run(
                    'INSERT INTO cursos (nombre, descripcion, profesor_id) VALUES (?, ?, ?)',
                    ['Matemáticas Avanzadas', 'Curso de cálculo diferencial e integral', 1]
                );
                
                db.run(
                    'INSERT INTO cursos (nombre, descripcion, profesor_id) VALUES (?, ?, ?)',
                    ['Programación Web', 'HTML, CSS, JavaScript y Node.js', 1]
                );
                
                // Insertar inscripciones
                setTimeout(() => {
                    db.run('INSERT INTO inscripciones (alumno_id, curso_id) VALUES (?, ?)', [2, 1]);
                    db.run('INSERT INTO inscripciones (alumno_id, curso_id) VALUES (?, ?)', [2, 2]);
                    db.run('INSERT INTO inscripciones (alumno_id, curso_id) VALUES (?, ?)', [3, 1]);
                    
                    // Insertar calificaciones
                    db.run('INSERT INTO calificaciones (alumno_id, curso_id, tarea, calificacion) VALUES (?, ?, ?, ?)', 
                           [2, 1, 'Examen Parcial 1', 8.5]);
                    db.run('INSERT INTO calificaciones (alumno_id, curso_id, tarea, calificacion) VALUES (?, ?, ?, ?)', 
                           [2, 2, 'Proyecto HTML', 9.0]);
                    
                    console.log('Datos de ejemplo insertados correctamente');
                }, 500);
            }, 500);
        }
    });
}

module.exports = db;
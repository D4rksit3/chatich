require('dotenv').config({ path: require('path').join(__dirname, '../../.env') });
const mongoose = require('mongoose');
const User = require('../models/User');
const Settings = require('../models/Settings');
const { DEFAULT_ROLE_PERMISSIONS } = require('./permissions');

const connectDB = require('./database');

const seed = async () => {
  await connectDB();

  // Crear admin por defecto
  const adminExists = await User.findOne({ role: 'admin' });
  if (!adminExists) {
    await User.create({
      username: 'admin',
      fullName: 'Administrador del Sistema',
      email: 'admin@ich.edu.pe',
      password: 'Admin@2024',
      role: 'admin',
      permissions: DEFAULT_ROLE_PERMISSIONS.admin,
    });
    console.log('✅ Admin creado: admin / Admin@2024');
  }

  // Configuraciones por defecto
  const defaultSettings = [
    { key: 'app_name', value: 'ChatV3 - Academia ICH', label: 'Nombre de la App', category: 'general', type: 'string' },
    { key: 'app_logo', value: null, label: 'Logo de la App', category: 'general', type: 'string' },
    { key: 'registration_enabled', value: false, label: 'Registro público habilitado', category: 'general', type: 'boolean' },
    { key: 'max_file_size_mb', value: 50, label: 'Tamaño máx. de archivo (MB)', category: 'uploads', type: 'number' },
    { key: 'allowed_file_types', value: 'image,audio,video,pdf,doc', label: 'Tipos de archivo permitidos', category: 'uploads', type: 'string' },
    { key: 'maintenance_mode', value: false, label: 'Modo mantenimiento', category: 'general', type: 'boolean' },
    { key: 'default_role', value: 'alumno', label: 'Rol por defecto', category: 'users', type: 'string' },
    { key: 'message_retention_days', value: 365, label: 'Retención de mensajes (días)', category: 'messages', type: 'number' },
  ];

  for (const s of defaultSettings) {
    await Settings.findOneAndUpdate({ key: s.key }, s, { upsert: true });
  }
  console.log('✅ Configuraciones por defecto creadas');

  await mongoose.disconnect();
  console.log('✅ Seed completado');
};

seed().catch(console.error);

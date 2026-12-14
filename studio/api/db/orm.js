import { DataTypes, Sequelize } from 'sequelize';

export const sequelize = new Sequelize(process.env.DATABASE_URL, {
  dialect: 'postgres', logging: false,
  pool: { max: 5, min: 0, idle: 10_000, acquire: 4_000 }
});

export const StudioUser = sequelize.define('StudioUser', {
  id: { type: DataTypes.UUID, primaryKey: true },
  email: { type: DataTypes.STRING, allowNull: false, unique: true },
  role: { type: DataTypes.STRING, allowNull: false, defaultValue: 'owner' }
}, { tableName: 'studio_users', timestamps: false });

export const Project = sequelize.define('Project', {
  id: { type: DataTypes.UUID, primaryKey: true },
  ownerId: { type: DataTypes.UUID, allowNull: false, field: 'owner_id' },
  name: { type: DataTypes.STRING(80), allowNull: false },
  description: { type: DataTypes.STRING(500), allowNull: false, defaultValue: '' },
  createdAt: { type: DataTypes.DATE, field: 'created_at' },
  updatedAt: { type: DataTypes.DATE, field: 'updated_at' }
}, { tableName: 'projects', underscored: true });

export const ListeningSession = sequelize.define('ListeningSession', {
  id: { type: DataTypes.UUID, primaryKey: true },
  projectId: { type: DataTypes.UUID, allowNull: false, field: 'project_id' },
  title: { type: DataTypes.STRING(160), allowNull: false },
  artist: { type: DataTypes.STRING(160), allowNull: false, defaultValue: '' },
  musicSource: { type: DataTypes.STRING, allowNull: false, field: 'music_source' },
  playedAt: { type: DataTypes.DATE, field: 'played_at' }
}, { tableName: 'listening_sessions', createdAt: false, updatedAt: false });

export const ProjectEvent = sequelize.define('ProjectEvent', {
  id: { type: DataTypes.BIGINT, primaryKey: true, autoIncrement: true },
  projectId: { type: DataTypes.UUID, allowNull: false, field: 'project_id' },
  actorId: { type: DataTypes.UUID, allowNull: false, field: 'actor_id' },
  eventType: { type: DataTypes.STRING, allowNull: false, field: 'event_type' },
  details: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} }
}, { tableName: 'project_events', createdAt: 'created_at', updatedAt: false });

StudioUser.hasMany(Project, { foreignKey: 'ownerId', as: 'projects' });
Project.belongsTo(StudioUser, { foreignKey: 'ownerId', as: 'owner' });
Project.hasMany(ListeningSession, { foreignKey: 'projectId', as: 'sessions' });
ListeningSession.belongsTo(Project, { foreignKey: 'projectId', as: 'project' });

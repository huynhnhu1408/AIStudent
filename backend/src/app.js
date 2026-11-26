require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');

const { sequelize } = require('./models');
const errorHandler = require('./middlewares/errorHandler');
const seedDemoUsers = require('./seeders/demoUsers');

const authRoutes = require('./routes/auth.routes');
const { subjectRouter, topicRouter } = require('./routes/subject.routes');
const questionRoutes = require('./routes/question.routes');
const aiRoutes = require('./routes/ai.routes');
const examRoutes = require('./routes/exam.routes');
const attemptRoutes = require('./routes/attempt.routes');
const statsRoutes = require('./routes/stats.routes');

const app = express();

// Middleware
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173', credentials: true }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));
app.use('/uploads', express.static(path.join(__dirname, '..', 'uploads'), {
  dotfiles: 'deny',
  index: false,
  maxAge: '1d',
}));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRouter);
app.use('/api/topics', topicRouter);
app.use('/api/questions', questionRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/attempts', attemptRoutes);
app.use('/api/stats', statsRoutes);

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'OK', timestamp: new Date() }));

// Error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

const start = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ Database connected');
    await sequelize.sync({ alter: true }); // sync models
    console.log('✅ Models synced');
    if (process.env.NODE_ENV !== 'production') {
      await seedDemoUsers();
      console.log('✅ Demo accounts ready');
    }
    app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
  } catch (err) {
    console.error('❌ Failed to start server:', err);
    process.exit(1);
  }
};

start();

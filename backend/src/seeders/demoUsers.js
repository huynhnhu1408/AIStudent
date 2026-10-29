const { User } = require('../models');

const demoUsers = [
  { name: 'Demo Lecturer', email: 'lecturer@demo.com', password: '123456', role: 'lecturer' },
  { name: 'Demo Student', email: 'student@demo.com', password: '123456', role: 'student' },
];

const seedDemoUsers = async () => {
  for (const demoUser of demoUsers) {
    const [user, created] = await User.findOrCreate({
      where: { email: demoUser.email },
      defaults: demoUser,
    });

    if (created) continue;

    const passwordMatches = await user.validatePassword(demoUser.password);
    if (
      user.name !== demoUser.name
      || user.role !== demoUser.role
      || !user.is_active
      || !passwordMatches
    ) {
      user.set({ ...demoUser, is_active: true });
      await user.save();
    }
  }
};

module.exports = seedDemoUsers;

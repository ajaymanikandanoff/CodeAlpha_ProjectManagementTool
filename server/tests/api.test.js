import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';

let mongod;
let app;
let ownerToken;
let memberToken;
let viewerToken;
let workspaceId;
let projectId;
let taskId;

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri('strata_test'));
  app = createApp();
});

after(async () => {
  await mongoose.disconnect();
  if (mongod) await mongod.stop();
});

test('Auth: register, duplicate rejection, and login', async () => {
  const regRes = await request(app).post('/api/auth/register').send({
    name: 'Alice Owner',
    email: 'alice@test.dev',
    password: 'Password123!',
    jobTitle: 'Engineering Lead',
  });
  assert.equal(regRes.status, 201);
  assert.ok(regRes.body.token);
  ownerToken = regRes.body.token;

  const dupRes = await request(app).post('/api/auth/register').send({
    name: 'Alice Two',
    email: 'alice@test.dev',
    password: 'Password123!',
  });
  assert.equal(dupRes.status, 409);

  const memberRes = await request(app).post('/api/auth/register').send({
    name: 'Bob Member',
    email: 'bob@test.dev',
    password: 'Password123!',
  });
  assert.equal(memberRes.status, 201);
  memberToken = memberRes.body.token;

  const viewerRes = await request(app).post('/api/auth/register').send({
    name: 'Vera Viewer',
    email: 'vera@test.dev',
    password: 'Password123!',
  });
  assert.equal(viewerRes.status, 201);
  viewerToken = viewerRes.body.token;

  const loginRes = await request(app).post('/api/auth/login').send({
    email: 'alice@test.dev',
    password: 'Password123!',
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.body.user.email, 'alice@test.dev');
});

test('Workspace CRUD & RBAC member management', async () => {
  const createWs = await request(app)
    .post('/api/workspaces')
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'Core Platform', description: 'Main engineering workspace' });
  assert.equal(createWs.status, 201);
  workspaceId = createWs.body.workspace._id;

  const addMember = await request(app)
    .post(`/api/workspaces/${workspaceId}/members`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ email: 'bob@test.dev', role: 'member' });
  assert.equal(addMember.status, 201);

  const addViewer = await request(app)
    .post(`/api/workspaces/${workspaceId}/members`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ email: 'vera@test.dev', role: 'viewer' });
  assert.equal(addViewer.status, 201);

  // Member cannot edit workspace settings
  const forbiddenPatch = await request(app)
    .patch(`/api/workspaces/${workspaceId}`)
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ name: 'Hacked' });
  assert.equal(forbiddenPatch.status, 403);

  const ownerPatch = await request(app)
    .patch(`/api/workspaces/${workspaceId}`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ description: 'Updated description' });
  assert.equal(ownerPatch.status, 200);
  assert.equal(ownerPatch.body.workspace.description, 'Updated description');
});

test('Project CRUD & Task CRUD + Kanban Move + Comments + Viewer RBAC', async () => {
  const projRes = await request(app)
    .post(`/api/workspaces/${workspaceId}/projects`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ name: 'Release v1', key: 'REL', status: 'active' });
  assert.equal(projRes.status, 201);
  projectId = projRes.body.project._id;

  // Viewer cannot create task
  const viewerTask = await request(app)
    .post(`/api/workspaces/${workspaceId}/tasks`)
    .set('Authorization', `Bearer ${viewerToken}`)
    .send({ projectId, title: 'Blocked task' });
  assert.equal(viewerTask.status, 403);

  // Member creates task
  const taskRes = await request(app)
    .post(`/api/workspaces/${workspaceId}/tasks`)
    .set('Authorization', `Bearer ${memberToken}`)
    .send({
      projectId,
      title: 'Ship API authentication',
      priority: 'high',
      status: 'todo',
      tags: ['auth', 'backend'],
    });
  assert.equal(taskRes.status, 201);
  assert.equal(taskRes.body.task.taskKey, 'REL-1');
  taskId = taskRes.body.task._id;

  // Kanban drag-and-drop move
  const moveRes = await request(app)
    .patch(`/api/tasks/${taskId}/move`)
    .set('Authorization', `Bearer ${memberToken}`)
    .send({ status: 'completed', order: 0 });
  assert.equal(moveRes.status, 200);
  assert.equal(moveRes.body.task.status, 'completed');
  assert.ok(moveRes.body.task.completedAt);

  // Add comment
  const commentRes = await request(app)
    .post(`/api/tasks/${taskId}/comments`)
    .set('Authorization', `Bearer ${ownerToken}`)
    .send({ content: 'Looks solid, verified in staging!' });
  assert.equal(commentRes.status, 201);

  // Analytics & Activity verification
  const analyticsRes = await request(app)
    .get(`/api/workspaces/${workspaceId}/analytics`)
    .set('Authorization', `Bearer ${viewerToken}`);
  assert.equal(analyticsRes.status, 200);
  assert.equal(analyticsRes.body.summary.totalTasks, 1);
  assert.equal(analyticsRes.body.summary.completedTasks, 1);

  const actRes = await request(app)
    .get(`/api/workspaces/${workspaceId}/activities`)
    .set('Authorization', `Bearer ${viewerToken}`);
  assert.equal(actRes.status, 200);
  assert.ok(actRes.body.activities.length >= 3);
});

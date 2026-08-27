'use strict';

const { randomUUID } = require('crypto');

// The board data is intentionally kept in memory so the project can run
// without MongoDB. Restarting the server clears all boards and messages.
const boards = new Map();

function getBoard(boardName) {
  return boards.get(boardName);
}

function getThread(boardName, threadId) {
  const board = getBoard(boardName);
  if (!board || !threadId) return null;
  return board.find(thread => thread._id === threadId) || null;
}

function publicReply(reply) {
  return {
    _id: reply._id,
    text: reply.text,
    created_on: reply.created_on
  };
}

function publicThread(thread, replyLimit) {
  let replies = thread.replies.slice();
  if (replyLimit !== undefined) replies = replies.slice(-replyLimit);

  return {
    _id: thread._id,
    text: thread.text,
    created_on: thread.created_on,
    bumped_on: thread.bumped_on,
    replies: replies.map(publicReply),
    replycount: thread.replies.length
  };
}

function browserFormRequest(req) {
  return (req.get('accept') || '').includes('text/html');
}

function sendNotFound(res, message) {
  return res.status(404).type('text').send(message);
}

module.exports = function (app) {
  app.route('/api/threads/:board')
    .post((req, res) => {
      const boardName = req.params.board;
      const { text, delete_password: deletePassword } = req.body;
      if (!boardName || !text || !deletePassword) {
        return res.status(400).json({ error: 'text and delete_password are required' });
      }

      const now = new Date();
      const thread = {
        _id: randomUUID(),
        text,
        created_on: now,
        bumped_on: now,
        reported: false,
        delete_password: deletePassword,
        replies: []
      };
      const board = getBoard(boardName) || [];
      board.push(thread);
      boards.set(boardName, board);

      if (browserFormRequest(req)) {
        return res.redirect('/b/' + encodeURIComponent(boardName) + '/');
      }
      return res.json(thread);
    })
    .get((req, res) => {
      const board = getBoard(req.params.board) || [];
      const threads = board
        .slice()
        .sort((a, b) => b.bumped_on - a.bumped_on)
        .slice(0, 10)
        .map(thread => publicThread(thread, 3));
      return res.json(threads);
    })
    .put((req, res) => {
      const threadId = req.body.thread_id || req.body.report_id;
      const thread = getThread(req.params.board, threadId);
      if (!thread) return sendNotFound(res, 'Thread not found');

      thread.reported = true;
      return res.type('text').send('reported');
    })
    .delete((req, res) => {
      const { thread_id: threadId, delete_password: deletePassword } = req.body;
      const board = getBoard(req.params.board);
      const thread = getThread(req.params.board, threadId);
      if (!thread) return sendNotFound(res, 'Thread not found');
      if (thread.delete_password !== deletePassword) {
        return res.type('text').send('incorrect password');
      }

      boards.set(req.params.board, board.filter(item => item._id !== threadId));
      return res.type('text').send('success');
    });

  app.route('/api/replies/:board')
    .post((req, res) => {
      const { thread_id: threadId, text, delete_password: deletePassword } = req.body;
      const thread = getThread(req.params.board, threadId);
      if (!thread) return sendNotFound(res, 'Thread not found');
      if (!text || !deletePassword) {
        return res.status(400).json({ error: 'text and delete_password are required' });
      }

      const now = new Date();
      const reply = {
        _id: randomUUID(),
        text,
        created_on: now,
        reported: false,
        delete_password: deletePassword
      };
      thread.replies.push(reply);
      thread.bumped_on = now;

      if (browserFormRequest(req)) {
        return res.redirect('/b/' + encodeURIComponent(req.params.board) + '/' + encodeURIComponent(threadId));
      }
      return res.json(reply);
    })
    .get((req, res) => {
      const thread = getThread(req.params.board, req.query.thread_id);
      if (!thread) return sendNotFound(res, 'Thread not found');
      return res.json(publicThread(thread));
    })
    .put((req, res) => {
      const { thread_id: threadId, reply_id: replyId } = req.body;
      const thread = getThread(req.params.board, threadId);
      const reply = thread && thread.replies.find(item => item._id === replyId);
      if (!reply) return sendNotFound(res, 'Reply not found');

      reply.reported = true;
      return res.type('text').send('reported');
    })
    .delete((req, res) => {
      const { thread_id: threadId, reply_id: replyId, delete_password: deletePassword } = req.body;
      const thread = getThread(req.params.board, threadId);
      const reply = thread && thread.replies.find(item => item._id === replyId);
      if (!reply) return sendNotFound(res, 'Reply not found');
      if (reply.delete_password !== deletePassword) {
        return res.type('text').send('incorrect password');
      }

      reply.text = '[deleted]';
      return res.type('text').send('success');
    });
};

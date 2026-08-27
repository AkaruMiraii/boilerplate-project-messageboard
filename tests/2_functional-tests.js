const chaiHttp = require('chai-http');
const chai = require('chai');
const assert = chai.assert;
const server = require('../server');

chai.use(chaiHttp);

suite('Functional Tests', function() {
  this.timeout(10000);

  const board = 'fcc_test_' + Date.now();
  const threadPassword = 'thread-password';
  const replyPassword = 'reply-password';
  let threadId;
  let replyId;

  test('POST /api/threads/:board creates a thread with the required fields', function(done) {
    chai.request(server)
      .post('/api/threads/' + board)
      .send({ text: 'A test thread', delete_password: threadPassword })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.containsAllKeys(res.body, [
          '_id', 'text', 'created_on', 'bumped_on', 'reported', 'delete_password', 'replies'
        ]);
        assert.equal(res.body.text, 'A test thread');
        assert.equal(res.body.created_on, res.body.bumped_on);
        assert.isFalse(res.body.reported);
        assert.equal(res.body.delete_password, threadPassword);
        assert.isArray(res.body.replies);
        threadId = res.body._id;
        done();
      });
  });

  test('POST /api/replies/:board creates a reply and bumps its thread', function(done) {
    chai.request(server)
      .post('/api/replies/' + board)
      .send({ thread_id: threadId, text: 'A test reply', delete_password: replyPassword })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.containsAllKeys(res.body, ['_id', 'text', 'created_on', 'reported', 'delete_password']);
        assert.equal(res.body.text, 'A test reply');
        assert.isFalse(res.body.reported);
        assert.equal(res.body.delete_password, replyPassword);
        replyId = res.body._id;

        chai.request(server)
          .get('/api/replies/' + board)
          .query({ thread_id: threadId })
          .end(function(getErr, getRes) {
            assert.isNull(getErr);
            assert.equal(getRes.body.bumped_on, res.body.created_on);
            done();
          });
      });
  });

  test('GET /api/threads/:board returns public thread data only', function(done) {
    chai.request(server)
      .get('/api/threads/' + board)
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.isArray(res.body);
        assert.equal(res.body[0]._id, threadId);
        assert.notProperty(res.body[0], 'delete_password');
        assert.notProperty(res.body[0], 'reported');
        assert.equal(res.body[0].replycount, 1);
        assert.lengthOf(res.body[0].replies, 1);
        assert.notProperty(res.body[0].replies[0], 'delete_password');
        assert.notProperty(res.body[0].replies[0], 'reported');
        done();
      });
  });

  test('GET /api/replies/:board returns the full public thread', function(done) {
    chai.request(server)
      .get('/api/replies/' + board)
      .query({ thread_id: threadId })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.equal(res.body._id, threadId);
        assert.lengthOf(res.body.replies, 1);
        assert.equal(res.body.replies[0]._id, replyId);
        assert.notProperty(res.body, 'delete_password');
        assert.notProperty(res.body, 'reported');
        assert.notProperty(res.body.replies[0], 'delete_password');
        assert.notProperty(res.body.replies[0], 'reported');
        done();
      });
  });

  test('PUT /api/threads/:board reports a thread', function(done) {
    chai.request(server)
      .put('/api/threads/' + board)
      .send({ thread_id: threadId })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.equal(res.text, 'reported');
        done();
      });
  });

  test('PUT /api/replies/:board reports a reply', function(done) {
    chai.request(server)
      .put('/api/replies/' + board)
      .send({ thread_id: threadId, reply_id: replyId })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.equal(res.text, 'reported');
        done();
      });
  });

  test('DELETE /api/threads/:board rejects an incorrect password', function(done) {
    chai.request(server)
      .delete('/api/threads/' + board)
      .send({ thread_id: threadId, delete_password: 'incorrect' })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.equal(res.text, 'incorrect password');
        done();
      });
  });

  test('DELETE /api/replies/:board rejects an incorrect password', function(done) {
    chai.request(server)
      .delete('/api/replies/' + board)
      .send({ thread_id: threadId, reply_id: replyId, delete_password: 'incorrect' })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.equal(res.text, 'incorrect password');
        done();
      });
  });

  test('DELETE /api/replies/:board replaces reply text after password verification', function(done) {
    chai.request(server)
      .delete('/api/replies/' + board)
      .send({ thread_id: threadId, reply_id: replyId, delete_password: replyPassword })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.equal(res.text, 'success');

        chai.request(server)
          .get('/api/replies/' + board)
          .query({ thread_id: threadId })
          .end(function(getErr, getRes) {
            assert.isNull(getErr);
            assert.equal(getRes.body.replies[0].text, '[deleted]');
            done();
          });
      });
  });

  test('DELETE /api/threads/:board removes a thread after password verification', function(done) {
    chai.request(server)
      .delete('/api/threads/' + board)
      .send({ thread_id: threadId, delete_password: threadPassword })
      .end(function(err, res) {
        assert.isNull(err);
        assert.equal(res.status, 200);
        assert.equal(res.text, 'success');

        chai.request(server)
          .get('/api/threads/' + board)
          .end(function(getErr, getRes) {
            assert.isNull(getErr);
            assert.deepEqual(getRes.body, []);
            done();
          });
      });
  });

});

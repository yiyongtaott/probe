import test from 'node:test'
import assert from 'node:assert/strict'
import {
  collectWebRtcPublicIps,
  isPublicIp,
  normalizeIp,
  parseCandidateIps,
} from '../src/utils/webrtcLeak.js'

test('public IP filtering rejects private, loopback and placeholder ranges', () => {
  assert.equal(isPublicIp('101.28.223.209'), true)
  assert.equal(isPublicIp('8.8.8.8'), true)
  assert.equal(isPublicIp('192.168.1.2'), false)
  assert.equal(isPublicIp('10.0.0.2'), false)
  assert.equal(isPublicIp('172.16.0.1'), false)
  assert.equal(isPublicIp('127.0.0.1'), false)
  assert.equal(isPublicIp('169.254.1.1'), false)
  assert.equal(isPublicIp('100.64.0.1'), false)
  assert.equal(isPublicIp('::1'), false)
  assert.equal(isPublicIp('fd00::1'), false)
  assert.equal(isPublicIp('fe80::1'), false)
  assert.equal(isPublicIp('::ffff:192.168.1.2'), false)
  assert.equal(isPublicIp('::ffff:8.8.8.8'), true)
  assert.equal(normalizeIp('::ffff:8.8.8.8'), '8.8.8.8')
})

test('ICE candidate parsing keeps public host and srflx addresses only', () => {
  assert.deepEqual(parseCandidateIps(
    'candidate:842163049 1 udp 1677729535 203.0.113.5 54321 typ srflx raddr 10.0.0.2 rport 54321'
  ), [], 'documentation addresses are not usable public leaks')
  assert.deepEqual(parseCandidateIps(
    'candidate:842163049 1 udp 1677729535 8.8.8.8 54321 typ srflx raddr 10.0.0.2 rport 54321'
  ), [{ ip: '8.8.8.8', type: 'srflx' }])
  assert.deepEqual(parseCandidateIps(
    'candidate:2 1 udp 2122260223 10.0.0.2 54322 typ host'
  ), [])
  assert.deepEqual(parseCandidateIps(
    'candidate:3 1 udp 2122260223 1.1.1.1 54323 typ host'
  ), [{ ip: '1.1.1.1', type: 'host' }])
  assert.deepEqual(parseCandidateIps('candidate:4 1 udp 1 101.28.223.209 54324 typ relay'), [])
})

test('WebRTC collection gathers STUN candidates and closes the peer connection', async () => {
  const instances = []
  class FakePeerConnection {
    constructor(config) {
      this.config = config
      this.onicecandidate = null
      instances.push(this)
    }
    createDataChannel() {}
    async createOffer() { return { type: 'offer', sdp: 'v=0' } }
    async setLocalDescription() {
      setTimeout(() => {
        this.onicecandidate?.({ candidate: { candidate: 'candidate:1 1 udp 2122260223 8.8.8.8 54321 typ srflx raddr 10.0.0.2 rport 54321' } })
        this.onicecandidate?.({ candidate: { candidate: 'candidate:2 1 udp 2122260223 10.0.0.2 54322 typ host' } })
        this.onicecandidate?.({ candidate: null })
      }, 0)
    }
    close() { this.closed = true }
  }
  const result = await collectWebRtcPublicIps({
    RTCPeerConnectionImpl: FakePeerConnection,
    timeoutMs: 1000,
    graceMs: 10,
  })
  assert.deepEqual(result, { ips: ['8.8.8.8'], supported: true })
  assert.equal(instances.length, 1)
  assert.ok(instances[0].config.iceServers.length >= 2)
  assert.equal(instances[0].closed, true)
  assert.deepEqual(await collectWebRtcPublicIps({ RTCPeerConnectionImpl: undefined }), { ips: [], supported: false })
})

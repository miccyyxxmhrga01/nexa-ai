import unittest
from unittest.mock import patch

import httpx
import numpy as np

import server


class VoiceActivityTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app, client=('127.0.0.1', 1234)), base_url='http://localhost')
        self.addAsyncCleanup(self.client.aclose)
        self.pcm = bytes(16000 * 2 * 4)

    async def test_detector_reports_a_pause_without_transcribing_or_checking_the_speaker(self):
        result = {'speech_samples': 8000, 'last_speech_end': 16000}
        with patch.object(server, 'speech_activity', return_value=result), patch.object(server, '_transcribe') as decode, patch.object(server.owner_voice, 'verify') as verify, patch.object(server, 'log') as log:
            response = await self.client.post('/api/vad', content=self.pcm)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), result)
        decode.assert_not_called()
        verify.assert_not_called()
        log.assert_not_called()

    async def test_invalid_or_oversized_audio_is_rejected_before_detection(self):
        with patch.object(server, 'speech_activity') as detect:
            for data, status in ((b'', 400), (b'\x01', 400), (bytes(16000 * 2 * 9), 413)):
                response = await self.client.post('/api/vad', content=data)
                self.assertEqual(response.status_code, status)
        detect.assert_not_called()

    async def test_cross_origin_audio_is_rejected(self):
        with patch.object(server, 'speech_activity') as detect:
            response = await self.client.post('/api/vad', headers={'Origin': 'https://example.com'}, content=self.pcm)
        self.assertEqual(response.status_code, 403)
        detect.assert_not_called()

    async def test_detector_failure_keeps_the_client_fallback_available(self):
        with patch.object(server, 'speech_activity', side_effect=RuntimeError('test failure')):
            response = await self.client.post('/api/vad', content=self.pcm)
        self.assertEqual(response.status_code, 503)

    def test_activity_returns_speech_samples_and_last_end_not_silence_duration(self):
        spans = [{'start': 200, 'end': 1000}, {'start': 1400, 'end': 1900}]
        with patch('faster_whisper.vad.get_speech_timestamps', return_value=spans):
            result = server.speech_activity(np.zeros(64000, np.float32))
        self.assertEqual(result, {'speech_samples': 1300, 'last_speech_end': 1900})


if __name__ == '__main__':
    unittest.main()

import json
import subprocess
import unittest
from pathlib import Path
from unittest.mock import Mock, patch

import httpx

import server


class ActionTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.object(server, 'WINDOWS', True))
        self.enterContext(patch.object(server, 'start_apps', return_value=[
            ('Google Chrome', 'chrome-app'), ('Calculator', 'calculator-app'),
            ('Obsidian', 'obsidian-app'), ('Notepad', 'notepad-app'),
        ]))

    def test_existing_app_commands_work_without_ai(self):
        for command, target in [('Open Chrome', 'chrome-app'), ('Launch Calculator', 'calculator-app'),
                                ('Could you open Obsidian for me?', 'obsidian-app')]:
            plan = server.plan_action(command)
            self.assertEqual(plan['do'], 'open')
            self.assertEqual(plan['target'], target)
        self.assertIsNone(server.plan_action('How do I open Chrome?'))

    def test_axis_name_is_removed_from_commands_and_cannot_close_the_assistant(self):
        for command in ('Hey Axis, open Chrome', 'Axis open Chrome', 'Open Chrome, Axis please'):
            self.assertEqual(server.plan_action(command)['target'], 'chrome-app')
        self.assertIsNone(server.plan_action('Close Axis'))

    def test_video_requests_select_youtube_and_requested_browser(self):
        for command in ('Show me a video about space on YouTube in Chrome',
                        'Watch a video about space using Chrome', 'Play space on YouTube with Chrome'):
            plan = server.plan_action(command)
            self.assertEqual(plan, {'do': 'find', 'where': 'youtube', 'query': 'space', 'play': True, 'browser': 'chrome'})
        self.assertEqual(server.plan_action('Open YouTube in Chrome')['browser'], 'chrome')
        self.assertIsNone(server.plan_action('Explain how to play videos on YouTube'))

    def test_video_search_failure_opens_results_without_claiming_playback(self):
        plan = server.plan_action('Watch a video about space in Chrome')
        with patch.object(server, '_youtube_first', return_value=None), patch.object(server, '_open_web') as browser:
            reply = server.run_action(plan, 'Sir')
        browser.assert_called_once_with('https://www.youtube.com/results?search_query=space', 'chrome')
        self.assertNotIn('Playing', reply)
        self.assertIn('Sir', reply)

    def test_video_result_opens_the_video_in_requested_browser(self):
        plan = server.plan_action('Play space on YouTube in Chrome')
        with patch.object(server, '_youtube_first', return_value='https://www.youtube.com/watch?v=abcdefghijk'), patch.object(server, '_open_web') as browser:
            reply = server.run_action(plan)
        browser.assert_called_once_with('https://www.youtube.com/watch?v=abcdefghijk', 'chrome')
        self.assertIn('Opening', reply)

    def test_browser_launch_passes_a_url_as_a_separate_argument(self):
        with patch.object(Path, 'is_file', return_value=True), patch.object(server.subprocess, 'Popen') as launch:
            server._open_web('https://www.youtube.com/watch?v=abcdefghijk', 'chrome')
        args = launch.call_args.args[0]
        self.assertTrue(args[0].endswith('chrome.exe'))
        self.assertEqual(args[1], 'https://www.youtube.com/watch?v=abcdefghijk')
        self.assertNotIn('shell', launch.call_args.kwargs)

    def test_notification_requests_are_private_actions(self):
        for command in ('Read my notifications', 'Read my latest notifications', 'What are my notifications?',
                        'Do I have any new notifications?', 'Check Windows notifications', 'What notifications do I have?'):
            self.assertEqual(server.plan_action(command), {'do': 'notifications', 'private': True})
        self.assertEqual(server.plan_action('Enable notification access')['setup'], True)
        self.assertIsNone(server.plan_action('How do Windows notifications work?'))
        plan = server.plan_action('Open Chrome and read my notifications')
        self.assertEqual(plan['do'], 'many')
        self.assertTrue(plan['steps'][1]['private'])

    def test_notifications_use_native_helper_and_handle_empty_denied_and_errors(self):
        payloads = [
            ({'status': 'allowed', 'notifications': [{'app': 'Calendar', 'text': 'Private test reminder.'}]}, 'Calendar'),
            ({'status': 'allowed', 'notifications': []}, "aren't any readable"),
            ({'status': 'denied'}, 'Windows denied'),
            ({'status': 'unavailable'}, "isn't available"),
        ]
        for data, expected in payloads:
            result = Mock(stdout=json.dumps(data).encode())
            with patch.object(server.subprocess, 'run', return_value=result) as helper:
                self.assertIn(expected, server._read_notifications())
            self.assertIn(str(server.ROOT / 'notifications.ps1'), helper.call_args.args[0])
        with patch.object(server.subprocess, 'run', side_effect=subprocess.TimeoutExpired('powershell', 35)):
            self.assertIn("couldn't read", server._read_notifications())

    def test_address_does_not_cut_off_notification_text_without_punctuation(self):
        with patch.object(server, '_read_notifications', return_value='A reminder without punctuation'):
            reply = server.run_action({'do': 'notifications'}, 'Sir')
        self.assertEqual(reply, 'A reminder without punctuation, Sir.')


class NotificationApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.enterContext(patch.object(server, 'WINDOWS', True))
        self.enterContext(patch.object(server, 'memory', server.ObsidianMemory()))
        self.run = self.enterContext(patch.object(server, 'run_action', return_value='Private test notification.'))
        self.log = self.enterContext(patch.object(server, 'log'))
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=server.app, client=('127.0.0.1', 1234)), base_url='http://localhost')
        self.addAsyncCleanup(self.client.aclose)

    async def test_notification_contents_are_private_and_not_logged(self):
        response = await self.client.post('/api/chat', json={'messages': [{'role': 'user', 'content': 'Read my notifications'}]})
        events = [json.loads(line) for line in response.text.splitlines()]
        self.assertIn({'private': True}, events)
        self.assertIn({'t': 'Private test notification.'}, events)
        self.log.assert_not_called()

    async def test_remote_webpages_cannot_read_notifications(self):
        response = await self.client.post('/api/chat', headers={'Origin': 'https://example.com'}, json={'messages': [{'role': 'user', 'content': 'Read my notifications'}]})
        self.assertEqual(response.status_code, 403)
        self.run.assert_not_called()

    async def test_voice_errors_do_not_log_private_notification_text(self):
        with patch.object(server, 'installed_voices', return_value=['test-voice']), patch.object(server, '_synthesize', side_effect=ValueError('Private test notification.')):
            response = await self.client.post('/api/tts', json={'text': 'Private test notification.'})
        self.assertEqual(response.status_code, 500)
        self.assertTrue(self.log.called)
        self.assertNotIn('Private test notification.', str(self.log.call_args_list))


if __name__ == '__main__':
    unittest.main()

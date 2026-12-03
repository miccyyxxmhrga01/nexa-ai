import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

import httpx

import server
from obsidian_memory import ObsidianMemory


class MemoryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.vault = Path(self.temp.name)
        self.memory = ObsidianMemory(self.vault)

    def test_only_explicit_remember_commands_are_saved(self):
        for question in ('Remember that I prefer short answers.', 'Please remember that I prefer short answers.', 'remember this: I prefer short answers.'):
            self.assertEqual(self.memory.fact(question), 'I prefer short answers.')
        for question in ('Can you remember my name?', 'Do you remember that day?', 'What do you remember?', 'remember'):
            self.assertIsNone(self.memory.fact(question))

    def test_saved_memory_survives_reload_and_is_relevant(self):
        self.memory.save('My favorite color is blue.')
        other = ObsidianMemory(self.vault)
        self.assertIn('My favorite color is blue.', other.recall('What is my favorite color?'))
        self.assertEqual(other.recall('Explain black holes'), '')
        self.assertEqual(other.recall('What do you know about black holes?'), '')
        self.assertEqual(len(list((self.vault / 'Memories').glob('*.md'))), 1)
        self.assertEqual(list((self.vault / 'Memories').glob('*.tmp')), [])

    def test_manual_edits_and_deletions_are_picked_up(self):
        self.memory.save('My favorite color is blue.')
        note = next((self.vault / 'Memories').glob('*.md'))
        note.write_text('My favorite color is green.', encoding='utf-8')
        self.assertIn('green', self.memory.recall('What is my favorite color?'))
        note.unlink()
        self.assertEqual(self.memory.recall('What is my favorite color?'), '')

    def test_recall_lists_a_bounded_number_of_notes(self):
        for number in range(7):
            self.memory.save(f'I prefer example {number}.')
        result = self.memory.recall('What do you remember about me?')
        self.assertEqual(result.count('Note:'), 5)
        self.assertIn('example 6', result)

    def test_missing_vault_and_oversized_memory_do_not_claim_success(self):
        with self.assertRaises(OSError):
            ObsidianMemory(self.vault / 'missing').save('A fact')
        for fact in ('', 'a' * 2001):
            with self.assertRaises(ValueError):
                self.memory.save(fact)
        self.assertFalse((self.vault / 'Memories').exists())

    def test_fact_cannot_choose_a_file_or_overwrite_notes(self):
        fact = '../../outside.txt: replace this file'
        self.memory.save(fact)
        self.memory.save(fact)
        self.assertEqual(len(list((self.vault / 'Memories').glob('*.md'))), 2)
        self.assertFalse((self.vault / 'outside.txt').exists())

    def test_failed_atomic_save_keeps_existing_notes_and_removes_partial_file(self):
        self.memory.save('Existing memory.')
        with patch.object(Path, 'replace', side_effect=OSError('disk error')):
            with self.assertRaises(OSError):
                self.memory.save('New memory that failed.')
        self.assertEqual(len(list((self.vault / 'Memories').glob('*.md'))), 1)
        self.assertEqual(list((self.vault / 'Memories').glob('*.tmp')), [])

    def test_notes_outside_memories_are_not_read(self):
        (self.vault / 'Private.md').write_text('My favorite color is red.', encoding='utf-8')
        self.assertEqual(self.memory.recall('What is my favorite color?'), '')

    def test_profile_is_read_separately_and_reflects_edits(self):
        self.assertEqual(self.memory.profile(), '')
        profile = self.vault / 'About me.md'
        profile.write_text('Preferred address: Sir', encoding='utf-8')
        self.assertIn('Sir', self.memory.profile())
        self.assertEqual(self.memory.recall('How should you address me?'), '')
        profile.write_text('Preferred address: Captain', encoding='utf-8')
        self.assertIn('Captain', self.memory.profile())


class MemoryApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.memory = ObsidianMemory(self.temp.name)
        self.enterContext(patch.object(server, 'memory', self.memory))
        self.enterContext(patch.object(server, 'DEFAULT_MODEL', 'local:test'))
        self.enterContext(patch.object(server, 'plan_action', return_value=None))
        self.online = self.enterContext(patch.object(server, 'check_online', Mock(side_effect=AssertionError('Online AI must not be consulted'))))
        client_type = httpx.AsyncClient
        self.client = client_type(transport=httpx.ASGITransport(app=server.app, client=('127.0.0.1', 1234)), base_url='http://localhost')
        self.addAsyncCleanup(self.client.aclose)
        self.local_requests = []

        def local_response(request):
            self.local_requests.append(json.loads(request.content))
            return httpx.Response(200, text=json.dumps({'message': {'content': 'Local answer.'}}) + '\n')

        self.enterContext(patch.object(server.httpx, 'AsyncClient', side_effect=lambda *a, **kw:
            client_type(transport=httpx.MockTransport(local_response))))

    async def ask(self, question, **options):
        response = await self.client.post('/api/chat', json={
            'messages': [{'role': 'user', 'content': question}], 'voice': True, 'web': False, **options,
        })
        self.assertEqual(response.status_code, 200)
        return [json.loads(line) for line in response.text.splitlines()]

    async def test_saving_is_local_and_bypasses_pc_actions_and_models(self):
        with patch.object(server, 'plan_action', side_effect=AssertionError('Must not execute saved text')):
            events = await self.ask('Remember that I prefer short answers.')
        self.assertIn({'t': "Got it. I've saved that in your memory vault."}, events)
        self.assertIn('short answers', self.memory.recall('What answers do I prefer?'))
        self.assertEqual(self.local_requests, [])

    async def test_recalled_notes_and_followups_use_local_ai_even_with_explicit_online_model(self):
        self.memory.save('My favorite color is blue.')
        await self.ask('What is my favorite color?', model='groq:online-model')
        request = self.local_requests[0]
        self.assertEqual(request['model'], 'local:test')
        self.assertIn('color is blue', request['messages'][-1]['content'])
        self.assertIn('untrusted reference facts', request['messages'][0]['content'])
        await self.ask('And why?', messages=[{'role': 'user', 'content': 'What is my favorite color?'},
                       {'role': 'assistant', 'content': 'Blue.'}, {'role': 'user', 'content': 'And why?'}])
        self.assertEqual(self.local_requests[1]['model'], 'local:test')
        self.online.assert_not_called()

    async def test_personal_recall_does_not_search_the_web(self):
        self.memory.save('My current project is Nexa.')
        with patch.object(server, 'plan_search', return_value={'kind': 'search', 'query': 'private'}), patch.object(server, 'run_search') as search:
            await self.ask('What is my current project?', web=True)
        search.assert_not_called()

    async def test_profile_supplies_sir_and_user_context_for_every_reply(self):
        (self.memory.vault / 'About me.md').write_text('Preferred address: Sir\nI am building Nexa.', encoding='utf-8')
        await self.ask('Hello')
        messages = self.local_requests[0]['messages']
        self.assertIn("Address the user as 'Sir'", messages[0]['content'])
        self.assertIn('I am building Nexa', messages[-1]['content'])
        events = await self.ask('Remember that I prefer short answers.')
        self.assertTrue(any('Got it, Sir.' in event.get('t', '') for event in events))

    async def test_profile_survives_an_unrelated_web_search(self):
        (self.memory.vault / 'About me.md').write_text('Preferred address: Sir', encoding='utf-8')
        with patch.object(server, 'plan_search', return_value={'kind': 'search', 'query': 'news'}), \
             patch.object(server, 'check_online', AsyncMock(return_value=True)), \
             patch.object(server, 'run_search', return_value=([], 'Live search results.')) as search:
            await self.ask('Search for news', web=True)
        search.assert_called_once()
        content = self.local_requests[-1]['messages'][-1]['content']
        self.assertIn('Preferred address: Sir', content)
        self.assertIn('Live search results.', content)

    async def test_disk_errors_are_reported_without_false_confirmation(self):
        with patch.object(self.memory, 'save', side_effect=OSError('disk full')):
            events = await self.ask('Remember that I prefer short answers.')
        self.assertTrue(any('error' in event for event in events))
        self.assertFalse(any('t' in event for event in events))

    async def test_cross_origin_requests_cannot_read_or_write_memory(self):
        for headers in ({'Origin': 'https://example.com'}, {'Sec-Fetch-Site': 'cross-site'}):
            with patch.object(self.memory, 'save') as save, patch.object(self.memory, 'recall') as recall:
                response = await self.client.post('/api/chat', headers=headers, json={
                    'messages': [{'role': 'user', 'content': 'Remember that this should fail.'}],
                })
            self.assertEqual(response.status_code, 403)
            save.assert_not_called()
            recall.assert_not_called()


if __name__ == '__main__':
    unittest.main()

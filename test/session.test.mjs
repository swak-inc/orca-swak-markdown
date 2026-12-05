import { assert, mockEditorHost, test } from 'orca/testing';
import { openMarkdownSession } from '../src/document.js';

test('Orcaの保存で最新の変更を反映し、開いただけでは編集しない', async () => {
  const host = mockEditorHost({ text: '# 原稿' });
  try {
    const session = await openMarkdownSession(host.orca, () => assert.fail('予期しない競合'));
    assert.equal(host.edits.length, 0);
    session.change('# 変更1');
    session.change('# 変更2');
    await host.flush();
    assert.equal(host.text, '# 変更2');
    assert.equal(host.edits.length, 1);
    const replaced = new Promise(resolve => session.onReplace(resolve));
    host.replace('# 外部更新');
    assert.equal(await replaced, '# 外部更新');
    assert.equal(session.value, '# 外部更新');
  } finally {
    host.dispose();
  }
});

test('競合時は外部の本文を維持し、手元の編集を回収できる', async () => {
  const host = mockEditorHost({ text: '共通の元原稿' });
  const drafts = [];
  try {
    const session = await openMarkdownSession(host.orca, text => drafts.push(text));
    host.conflictNext('エージェントの版');
    session.change('手元の版');
    await host.flush();
    assert.equal(host.text, 'エージェントの版');
    assert.deepEqual(drafts, ['手元の版']);
  } finally {
    host.dispose();
  }
});

test('読み取り専用の文書はOrcaに書き戻さない', async () => {
  const host = mockEditorHost({ text: '記録' }, { readOnly: true });
  try {
    const session = await openMarkdownSession(host.orca, () => assert.fail('予期しない競合'));
    assert.equal(session.readOnly, true);
    session.change('変更');
    await host.flush();
    assert.equal(host.text, '記録');
    assert.equal(host.edits.length, 0);
  } finally {
    host.dispose();
  }
});

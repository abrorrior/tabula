# Open questions

Remove an item once answered; move the answer into the relevant doc.

- **Screenshot run and the background lifetime:** the run's queue lives in the background script's memory (`CaptureRunner`). Chrome's extension guidance says service workers can be stopped after about 30 s without events and should keep state in storage. Runs have worked so far, likely because the run's own browser calls keep it awake; not verified for a run that waits a long time on one page. Not decided whether to move the queue into `chrome.storage.session`.

document.getElementById('ver').textContent = 'v' + (new URLSearchParams(location.search).get('v') || '');

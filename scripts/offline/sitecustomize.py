"""Installed by explicit offline profile only; deny network before test imports."""
import socket

def deny(*args,**kwargs):raise RuntimeError('OFFLINE_NETWORK_DENIED')
socket.socket.connect=deny
socket.socket.connect_ex=deny
socket.create_connection=deny
socket.getaddrinfo=deny
socket._aion_offline_guard=True

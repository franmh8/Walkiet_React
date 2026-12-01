import React, {useMemo, useRef, type ReactNode} from 'react';
import {PanResponder, Platform, TouchableOpacity, View, type StyleProp, type ViewStyle} from 'react-native';

export function ChatThreadPressTarget({children, style, name, group, onOpen, onOptions}: {
  children:ReactNode;style:StyleProp<ViewStyle>;name:string;group:boolean;onOpen:()=>void;onOptions:()=>void;
}) {
  const live=useRef({group,onOpen,onOptions});live.current={group,onOpen,onOptions};
  const consumed=useRef(false);
  const start=useRef({x:0,y:0});
  const options=()=>{if(live.current.group){consumed.current=true;live.current.onOptions();}};
  const pan=useMemo(()=>PanResponder.create({
    onMoveShouldSetPanResponderCapture:(_event,gesture)=>live.current.group&&gesture.dx>16&&gesture.dx>Math.abs(gesture.dy)*1.4,
    onPanResponderGrant:()=>{consumed.current=true;},
    onPanResponderRelease:(_event,gesture)=>{if(gesture.dx>=72&&gesture.dx>Math.abs(gesture.dy)*1.4)options();},
    onPanResponderTerminationRequest:()=>true,
  }),[]);
  return <View {...pan.panHandlers}
    onTouchStart={event=>{const touch=event.nativeEvent.touches[0];if(touch)start.current={x:touch.pageX,y:touch.pageY};}}
    onTouchMove={event=>{const touch=event.nativeEvent.touches[0];if(touch&&Math.hypot(touch.pageX-start.current.x,touch.pageY-start.current.y)>10)consumed.current=true;}}>
    <TouchableOpacity style={style} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel={`Abrir chat ${name}`}
      accessibilityHint={group?'Mantén presionado o desliza a la derecha para ver opciones.':undefined}
      accessibilityActions={group?[{name:'activate',label:'Abrir chat'},{name:'longpress',label:'Opciones del grupo'}]:undefined}
      onAccessibilityAction={event=>{if(event.nativeEvent.actionName==='longpress')options();else if(event.nativeEvent.actionName==='activate')live.current.onOpen();}}
      onPressIn={()=>{consumed.current=false;}} onLongPress={group?options:undefined} delayLongPress={450}
      onPress={()=>{if(!consumed.current)live.current.onOpen();}}
      {...(Platform.OS==='web'?{
        onContextMenu:(event:any)=>{if(group){event.preventDefault();options();}},
        onKeyDown:(event:any)=>{if(group&&(event.key==='ContextMenu'||event.shiftKey&&event.key==='F10')){event.preventDefault();options();}},
      }:{})}
    >{children}</TouchableOpacity>
  </View>;
}
